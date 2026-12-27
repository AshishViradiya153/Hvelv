import "server-only";

import { randomUUID } from "node:crypto";
import { APIError } from "better-auth/api";

import { and, db, eq, ilike } from "@hvelv/db";
import { Member } from "@hvelv/db/schema";
import { escapeLikePattern } from "@hvelv/shared/lib/escapeLike";
import {
  createGate,
  MAX_TRIAL_WORKSPACES_PER_USER,
} from "@hvelv/stripe/catalog";

import { VALID_ORG_TYPES, type OrgType } from "@/lib/constants/orgTypes";
import { redis } from "@/lib/redis";
import { deleteIfOwner } from "@/lib/redisScripts";
import { REGION_CODES } from "@/lib/utils/regionMapping";
import { generateSlug, isReservedSlug } from "@/lib/utils/text/slug";

type OrganizationInput = {
  slug?: string | null;
  name?: string | null;
  metadata?: {
    industryType?: string;
    organizationType?: OrgType;
    region?: string;
    customType?: string | null;
    [key: string]: unknown;
  } | null;
};

// BA has no post-validation error hook, so a failed insert releases
// only via TTL. Keep it short so retries are not blocked for minutes.
const ORG_CREATION_LOCK_TTL_SECONDS = 30;

/** Lock held across validation AND the org insert; token-owned release (Lua CAS) on after-create. */
async function acquireOrgCreationLock(userId: string): Promise<string | null> {
  if (!redis) {
    // This lock is the trial-gate's only race protection (no DB
    // backstop). In production, missing Redis must fail closed like
    // the rate limiters — never silently create unlocked.
    if (process.env.NODE_ENV === "production") {
      throw new APIError("INTERNAL_SERVER_ERROR", {
        message: "Organization creation is temporarily unavailable",
      });
    }
    return null;
  }
  const token = `${userId}:${randomUUID()}`;
  const acquired = await redis.set(`trial-create:${userId}`, token, {
    nx: true,
    ex: ORG_CREATION_LOCK_TTL_SECONDS,
  });
  if (!acquired) {
    throw new APIError("TOO_MANY_REQUESTS", {
      message:
        "Organization creation is already in progress. Try again shortly.",
    });
  }
  heldCreationLocks.set(userId, token);
  return token;
}

// Tokens this process acquired, so release deletes only our own lock
// (CAS on the stored token) — never a later acquirer's.
const heldCreationLocks = new Map<string, string>();

export async function releaseOrgCreationLock(
  userId: string,
  token?: string,
): Promise<void> {
  const expected = token ?? heldCreationLocks.get(userId);
  if (expected && heldCreationLocks.get(userId) === expected) {
    heldCreationLocks.delete(userId);
  }
  if (!redis || !expected) return;
  try {
    await deleteIfOwner(redis, `trial-create:${userId}`, expected);
  } catch {
    // Lock release is best-effort; the TTL is the backstop.
  }
}

/** Single trial-gate definition for direct and Better Auth creation: owner-held orgs. */
export async function evaluateOwnedOrgGate(userId: string) {
  const ownedMemberships = await db.query.Member.findMany({
    where: { userId },
    with: {
      Organization: {
        columns: { id: true, slug: true },
        with: {
          OrgSubscriptions: { columns: { status: true, plan: true } },
        },
      },
    },
  });
  const ownerMemberships = await db
    .select({ organizationId: Member.organizationId })
    .from(Member)
    .where(and(eq(Member.userId, userId), eq(Member.role, "owner")));
  const ownerOrgIds = new Set(
    ownerMemberships.map((row) => row.organizationId),
  );
  const filteredMemberships = ownedMemberships.filter((m) =>
    ownerOrgIds.has(m.organizationId),
  );
  return createGate(
    filteredMemberships.map((membership) => {
      const organization = membership.Organization;
      const subscription = organization.OrgSubscriptions ?? null;
      return {
        id: organization.id,
        slug: organization.slug,
        role: "owner" as const,
        subscription: subscription
          ? {
              status: subscription.status,
              planKey: subscription.plan ?? null,
            }
          : null,
      };
    }),
  );
}

/** Shared creation validation; holds the per-user lock until the
 * after-create hook releases it (validation failures release at once). */
export async function authorizeOrgCreation(args: {
  organization: OrganizationInput;
  user: { id: string };
}) {
  const token = await acquireOrgCreationLock(args.user.id);
  try {
    return await authorizeOrgCreationLocked(args);
  } catch (error) {
    await releaseOrgCreationLock(args.user.id, token ?? undefined);
    throw error;
  }
}

async function authorizeOrgCreationLocked({
  organization,
  user,
}: {
  organization: OrganizationInput;
  user: { id: string };
}) {
  const sanitizedSlug = organization.slug?.trim()
    ? generateSlug(organization.slug)
    : generateSlug(organization.name || "untitled");
  const industryType =
    organization.metadata?.industryType ||
    organization.metadata?.organizationType;
  // "Other" submits free text as industryType plus customType (see
  // orgMetadataFromForm); validate that shape instead of rejecting it.
  const customTypeRaw = organization.metadata?.customType;
  const customType =
    typeof customTypeRaw === "string" && customTypeRaw.trim()
      ? customTypeRaw.trim().slice(0, 100)
      : null;
  const isOtherIndustry =
    industryType === "Other" ||
    (customType !== null && industryType === customType);
  if (
    industryType &&
    !isOtherIndustry &&
    !VALID_ORG_TYPES.includes(industryType as OrgType)
  ) {
    throw new APIError("BAD_REQUEST", {
      message: "Invalid industry type",
    });
  }
  if (isOtherIndustry && !customType && industryType === "Other") {
    throw new APIError("BAD_REQUEST", {
      message: "Please describe your industry",
    });
  }
  const regionRaw = organization.metadata?.region;
  const region =
    typeof regionRaw === "string" &&
    (REGION_CODES as readonly string[]).includes(regionRaw)
      ? regionRaw
      : undefined;
  if (regionRaw !== undefined && region === undefined) {
    throw new APIError("BAD_REQUEST", {
      message: "Invalid region",
    });
  }
  if (isReservedSlug(sanitizedSlug)) {
    throw new APIError("BAD_REQUEST", {
      message: "That URL is reserved. Please choose a different one.",
    });
  }
  const existingOrg = await db.query.Organization.findFirst({
    columns: { id: true },
    where: { slug: sanitizedSlug },
  });
  if (existingOrg) {
    throw new APIError("BAD_REQUEST", {
      message: "Organization with this URL already exists",
    });
  }
  const orgName = organization.name?.trim();
  if (orgName) {
    const existingName = await db.query.Organization.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) => ilike(t.name, escapeLikePattern(orgName)),
      },
    });
    if (existingName) {
      throw new APIError("BAD_REQUEST", {
        message: "Organization with this name already exists",
      });
    }
  }

  const gate = await evaluateOwnedOrgGate(user.id);
  if (!gate.ok) {
    throw new APIError("BAD_REQUEST", {
      message:
        gate.reason === "trial"
          ? `You already have ${MAX_TRIAL_WORKSPACES_PER_USER} organizations on a free trial. Subscribe or finish a trial before creating another.`
          : "You already have an organization that has not finished setup. Complete onboarding before creating another.",
    });
  }

  return {
    data: {
      ...organization,
      slug: sanitizedSlug,
      // Allowlist: caller metadata keys beyond the validated fields
      // (industry type, custom type, region) never reach storage.
      metadata: {
        ...(industryType ? { industryType } : {}),
        ...(customType ? { customType } : {}),
        ...(region ? { region } : {}),
      },
    },
  };
}
