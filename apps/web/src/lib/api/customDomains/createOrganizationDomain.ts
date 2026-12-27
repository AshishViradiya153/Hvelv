import "server-only";

import { db } from "@hvelv/db";
import { Domain } from "@hvelv/db/schema";
import { normalizeDomain } from "@hvelv/shared/lib/domain";

import { assertFeatureAllowed } from "@/features/billing/server/assertPlanLimit";
import { ApiError } from "@/lib/api/errors";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { isUniqueViolation } from "@/lib/db/pgDriverError";
import { isVercel } from "@/lib/env/envAccessors";

import { addDomainToVercel } from "./addDomainToVercel";
import { validateDomain } from "./domainValidation";
import { getDomainResponse } from "./getDomainResponse";
import { removeDomainFromVercel } from "./removeDomainFromVercel";

export type VercelDomainJson = {
  verified?: boolean | undefined;
  verification?:
    | Array<{
        type: string;
        domain: string;
        value: string;
      }>
    | undefined;
  error?: { code: string; message: string } | undefined;
};

export async function createOrganizationDomain(params: {
  organizationId: string;
  slug: string;
  expiredUrl?: string | null | undefined;
  notFoundUrl?: string | null | undefined;
  includeVercelDomainJson?: boolean | undefined;
}): Promise<{
  cleaned: string;
  domain: typeof Domain.$inferSelect;
  vercelDomainJson: VercelDomainJson | null;
}> {
  // Plan entitlement is enforced here (not in the UI): custom domains are
  // a paid tier and the create/verify calls hit Vercel's API.
  await assertFeatureAllowed(
    params.organizationId,
    "docLinkDomain",
    "Custom link domains require the Pro plan. Upgrade to use them.",
  );

  const validation = await validateDomain(params.slug);
  if (validation.error) {
    throw new ApiError({
      code: validation.code || "unprocessable_entity",
      message: validation.error,
    });
  }

  // Canonical apex form: serving paths strip www., so storage must too.
  const cleaned = normalizeDomain(params.slug);
  let vercelDomainJson: VercelDomainJson | null = null;

  // Only clean up a Vercel registration this request actually created;
  // a tolerated domain_already_in_use may be another org's live domain.
  let vercelCreated = false;
  if (isVercel()) {
    const vercelResponse = await addDomainToVercel(cleaned);
    if (
      vercelResponse.error &&
      vercelResponse.error.code !== "domain_already_in_use"
    ) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: vercelResponse.error.message,
      });
    }
    vercelCreated = !vercelResponse.error;
    if (params.includeVercelDomainJson) {
      vercelDomainJson = await getDomainResponse(cleaned);
    }
  }

  const domain = await db
    .transaction(async (tx) => {
      // Serialize creates per org: duplicate check + insert stay atomic.
      await advisoryXactLock(tx, `domain:primary:${params.organizationId}`);
      const existing = await tx.query.Domain.findFirst({
        columns: { id: true, archived: true },
        where: {
          organizationId: params.organizationId,
          slug: cleaned,
        },
      });
      if (existing) {
        throw new ApiError({
          code: "conflict",
          message: existing.archived
            ? "This domain already exists (archived). Restore it instead of adding it again."
            : "This domain already exists in your organization.",
        });
      }

      // Primary requires verified (same rule as manual promotion); a new
      // row is always unverified, so it never starts primary.
      const [created] = await tx
        .insert(Domain)
        .values({
          slug: cleaned,
          expiredUrl: params.expiredUrl ?? null,
          notFoundUrl: params.notFoundUrl ?? null,
          primary: false,
          organizationId: params.organizationId,
          verified: false,
        })
        .returning();

      if (!created) {
        throw new ApiError({
          code: "internal_server_error",
          message: "Failed to create domain",
        });
      }

      return created;
    })
    .catch(async (error: unknown) => {
      // Remove only a registration this request created (never a
      // tolerated domain_already_in_use, which may be another org's).
      if (vercelCreated && isVercel()) {
        await removeDomainFromVercel(cleaned).catch(() => undefined);
      }
      if (error instanceof ApiError) throw error;
      if (isUniqueViolation(error)) {
        throw new ApiError({
          code: "conflict",
          message: "Domain is already in use.",
        });
      }
      throw error;
    });

  return { cleaned, domain, vercelDomainJson };
}
