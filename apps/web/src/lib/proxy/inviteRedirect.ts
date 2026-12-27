import "server-only";

import { and, db, desc, eq, gt } from "@hvelv/db";
import { Invitation, Organization } from "@hvelv/db/schema";
import { canonicalEmail } from "@hvelv/shared/lib/recipientEmails";

import {
  INVITE_QUERY_PARAM,
  INVITE_REDIRECT_TTL_SEC,
} from "@/lib/proxy/customDomain";
import { redis } from "@/lib/redis";
import { incrWithExpire } from "@/lib/redisScripts";

function verKey(email: string): string {
  return `Hvelv:inviteRedirectVer:${email}`;
}

function cacheKey(
  email: string,
  slug: string | undefined,
  ver: number,
): string {
  return `Hvelv:inviteRedirect:${ver}:${email}:${slug ?? ""}`;
}

async function cacheVer(email: string): Promise<number> {
  if (!redis) return 0;
  try {
    const ver = await redis.get<number>(verKey(email));
    return typeof ver === "number" && Number.isFinite(ver) ? ver : 0;
  } catch {
    return 0;
  }
}

function isPrerenderNoise(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message.includes("prerender") ||
      error.message.includes("HANGING_PROMISE_REJECTION"))
  );
}

function invitePath(slug: string): string {
  return `/organization/${slug}?${INVITE_QUERY_PARAM}`;
}

async function pendingInviteSlug(
  email: string,
  orgSlug?: string,
): Promise<string | null> {
  if (orgSlug) {
    const [row] = await db
      .select({ slug: Organization.slug })
      .from(Invitation)
      .innerJoin(Organization, eq(Invitation.organizationId, Organization.id))
      .where(
        and(
          eq(Invitation.email, email),
          eq(Invitation.status, "pending"),
          gt(Invitation.expiresAt, new Date()),
          eq(Organization.slug, orgSlug),
        ),
      )
      .limit(1);
    return row?.slug ?? null;
  }

  const [row] = await db
    .select({ slug: Organization.slug })
    .from(Invitation)
    .innerJoin(Organization, eq(Invitation.organizationId, Organization.id))
    .where(
      and(
        eq(Invitation.email, email),
        eq(Invitation.status, "pending"),
        gt(Invitation.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(Invitation.createdAt))
    .limit(1);
  return row?.slug ?? null;
}

export async function resolvePendingInvitePath(
  userEmail: string,
  urlSlug?: string | null,
): Promise<string | null> {
  const email = canonicalEmail(userEmail);
  if (!email) return null;

  const slug = urlSlug?.trim() || undefined;
  const ver = await cacheVer(email);
  const key = cacheKey(email, slug, ver);

  if (redis) {
    try {
      const cached = await redis.get<{ to: string | null } | null>(key);
      if (cached !== null) return cached.to;
    } catch {
      // Best-effort cache read; uncached lookup below.
    }
  }

  try {
    const found = await pendingInviteSlug(email, slug);
    const path = found ? invitePath(found) : null;

    if (redis) {
      try {
        await redis.set(key, { to: path }, { ex: INVITE_REDIRECT_TTL_SEC });
      } catch {
        // A failed write only costs a lookup next request.
      }
    }

    return path;
  } catch (error) {
    if (!isPrerenderNoise(error)) {
      console.error("Error resolving pending invitation:", error);
    }
    return null;
  }
}

export async function invalidateInviteCache(userEmail: string): Promise<void> {
  if (!redis) return;
  const email = canonicalEmail(userEmail);
  if (!email) return;
  try {
    // INCR and EXPIRE must be atomic: a crash between them would leave a
    // version key with no TTL and every cached miss would stick to it forever.
    await incrWithExpire(redis, verKey(email), 60 * 60 * 24);
  } catch {
    // Key keeps its existing TTL.
  }
}
