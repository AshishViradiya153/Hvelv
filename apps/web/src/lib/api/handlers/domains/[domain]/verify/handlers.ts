import { LINK_DATA_CACHE_TAG } from "@/features/links/server/status/cacheTags";

import "server-only";

import { revalidateTag } from "next/cache";
import { NextRequest } from "next/server";
import { waitUntil } from "@vercel/functions";

import { and, db, eq, sql } from "@hvelv/db";
import { Domain } from "@hvelv/db/schema";
import { normalizeDomain } from "@hvelv/shared/lib/domain";
import { getApexDomain } from "@hvelv/shared/lib/registrableDomain";

import { assertFeatureAllowed } from "@/features/billing/server/assertPlanLimit";
import {
  getConfigResponse,
  getDomainOrThrow,
  getDomainResponse,
  verifyDomain as runVerifyDomain,
  verifiedClaimHeldByOther,
} from "@/lib/api/customDomains";
import { domainTxtMatches } from "@/lib/api/customDomains/domainTxtToken";
import { ApiError } from "@/lib/api/errors";
import {
  assertDomainManagePermission,
  type DomainActorArgs,
} from "@/lib/api/handlers/domains/handlers";
import type { RouteParams } from "@/lib/api/routeParams";
import { emitAudit } from "@/lib/audit/emitAudit";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { isUniqueViolation } from "@/lib/db/pgDriverError";
import { emitWebhook } from "@/lib/webhooks/emit";

interface DomainRouteParams extends RouteParams {
  domain: string;
}

export type DomainVerificationStatus =
  | "Valid Configuration"
  | "Pending Verification"
  | "Invalid Configuration"
  | "Domain Not Found"
  | "Conflicting DNS Records"
  | "Unknown Error";

/** Read-only: never call Vercel's verify endpoint or write to the DB. Clients poll
 * this on every mount, and a GET that mutates is not CSRF-safe. */
export async function getDomainVerificationStatusCore(
  _request: NextRequest,
  args: DomainActorArgs,
  params: DomainRouteParams,
) {
  const domainRecord = await getDomainOrThrow({
    organizationId: args.organizationId,
    domain: params.domain,
  });

  const domain = domainRecord.slug;
  const apexName = getApexDomain(domain);

  const [domainJson, configJson] = await Promise.all([
    getDomainResponse(domain),
    getConfigResponse(domain),
  ]);

  if (domainJson.error?.code === "not_found") {
    return {
      status: "Domain Not Found",
      response: { configJson, domainJson, apexName },
    };
  }
  if (domainJson.error) {
    return {
      status: "Unknown Error",
      response: { configJson, domainJson, apexName },
    };
  }

  if (configJson.conflicts && configJson.conflicts.length > 0) {
    return {
      status: "Conflicting DNS Records",
      response: { configJson, domainJson, apexName },
    };
  }

  if (!domainJson.verified) {
    return {
      status: "Pending Verification",
      response: { configJson, domainJson, apexName },
    };
  }

  const configUnknown =
    Boolean((configJson as { error?: unknown }).error) ||
    configJson.misconfigured === undefined;
  const status: DomainVerificationStatus = configUnknown
    ? "Unknown Error"
    : configJson.misconfigured
      ? "Invalid Configuration"
      : "Valid Configuration";

  return {
    status,
    response: { configJson, domainJson, apexName },
  };
}

export async function verifyDomainCore(
  _request: NextRequest,
  args: DomainActorArgs,
  params: DomainRouteParams,
) {
  assertDomainManagePermission(args);
  // Verify hits Vercel's mutation endpoint — same entitlement as create.
  await assertFeatureAllowed(
    args.organizationId,
    "docLinkDomain",
    "Custom link domains require the Pro plan. Upgrade to use them.",
  );

  const domainRecord = await getDomainOrThrow({
    organizationId: args.organizationId,
    domain: params.domain,
  });

  if (domainRecord.archived) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "Archived domains cannot be verified. Restore the domain first.",
    });
  }

  const domain = domainRecord.slug;
  const apexName = getApexDomain(domain);

  let status: DomainVerificationStatus = "Valid Configuration";

  const [initialDomainJson, configJson] = await Promise.all([
    getDomainResponse(domain),
    getConfigResponse(domain),
  ]);
  const domainJson = initialDomainJson;
  if (domainJson.error) {
    status = "Unknown Error";
    return {
      status,
      response: { configJson, domainJson, apexName },
    };
  }

  if (configJson.conflicts && configJson.conflicts.length > 0) {
    status = "Conflicting DNS Records";
    return {
      status,
      response: { configJson, domainJson, apexName },
    };
  }

  const updateWhere = and(
    eq(Domain.organizationId, args.organizationId),
    eq(Domain.slug, domain),
  );
  const domainReturning = {
    id: Domain.id,
    verified: Domain.verified,
    lastChecked: Domain.lastChecked,
  };
  /** One verified row per slug; grants serialize per canonical slug so
   * apex/www races cannot both pass before either writes. */
  const setVerified = async (value: boolean) => {
    try {
      const result = await db.transaction(async (tx) => {
        // Serialize both directions: the previous value is read under the
        // lock so concurrent flips emit exactly one transition audit.
        await advisoryXactLock(tx, `domain:claim:${normalizeDomain(domain)}`);
        if (
          value &&
          (await verifiedClaimHeldByOther(domain, domainRecord.id, tx))
        ) {
          return {
            outcome: "claimed" as const,
            updated: null,
            prevVerified: domainRecord.verified,
          };
        }
        const current = await tx.query.Domain.findFirst({
          columns: { verified: true },
          where: { id: domainRecord.id },
        });
        const [updated] = await tx
          .update(Domain)
          .set({
            verified: value,
            invalidSince: value
              ? null
              : sql`CASE WHEN ${Domain.verified} THEN now() ELSE ${Domain.invalidSince} END`,
            lastChecked: new Date(),
          })
          .where(
            value ? and(updateWhere, eq(Domain.archived, false)) : updateWhere,
          )
          .returning(domainReturning);
        return {
          outcome: "ok" as const,
          updated: updated ?? null,
          prevVerified: current?.verified ?? domainRecord.verified,
        };
      });
      if (value && result.outcome === "ok" && !result.updated) {
        // Row renamed/archived between check and grant: not granted.
        return { outcome: "claimed" as const, updated: null };
      }
      if (
        result.outcome === "ok" &&
        result.updated &&
        result.prevVerified !== value
      ) {
        if (result.updated.verified) {
          const { emit, notifyDomainVerified } =
            await import("@/features/notifications/server");
          waitUntil(
            emit("domain:verified", () =>
              notifyDomainVerified(args.organizationId, domain),
            ),
          );
        }
        await emitAudit(
          {
            organizationId: args.organizationId,
            action: result.updated.verified
              ? "DOMAIN_VERIFIED"
              : "DOMAIN_REVOKED",
            actor: args.auditActor,
            targets: [
              {
                type: "domain",
                id: result.updated.id,
                metadata: { name: domain },
              },
            ],
          },
          result.updated.verified ? "domain-verified" : "domain-revoked",
        );
      }
      if (value && result.outcome === "ok" && result.updated) {
        await emitWebhook({
          tx: db,
          organizationId: args.organizationId,
          eventIdSeed: `domain-verified:${result.updated.id}`,
          operation: { object: "domain", action: "verified" },
          record: {
            organization_id: args.organizationId,
            domain: { id: result.updated.id, slug: domain },
          },
          userId: args.userId,
        }).catch((error: unknown) => {
          console.error("[domains] domain.verified emit failed", {
            domain,
            error: error instanceof Error ? error.message : String(error),
          });
        });
      }
      return result;
    } catch (error) {
      if (value && isUniqueViolation(error)) {
        return { outcome: "claimed" as const, updated: null };
      }
      throw error;
    }
  };

  // Config API errors count as unknown; never grant verified from them.
  const configUnknown =
    Boolean((configJson as { error?: unknown }).error) ||
    configJson.misconfigured === undefined;

  // Ownership TXT proof is required for every grant (see domainTxtToken).
  const txtOk = await domainTxtMatches({
    id: domainRecord.id,
    slug: domain,
  });

  let domainUpdateResponse: {
    id: string;
    verified: boolean;
    lastChecked: Date;
  } | null;

  if (!domainJson.verified) {
    const verificationJson = await runVerifyDomain(domain);

    if (
      verificationJson.verified &&
      txtOk &&
      !configUnknown &&
      !configJson.misconfigured
    ) {
      const result = await setVerified(true);
      if (result.outcome === "ok") {
        status = "Valid Configuration";
        domainUpdateResponse = result.updated;
        revalidateTag(LINK_DATA_CACHE_TAG, { expire: 0 });
        return {
          status,
          response: {
            configJson,
            domainJson,
            apexName,
            verificationJson,
            domainUpdate: domainUpdateResponse,
          },
        };
      }
      status = "Conflicting DNS Records";
      return {
        status,
        response: { configJson, domainJson, apexName, verificationJson },
      };
    }

    status = "Pending Verification";
    return {
      status,
      response: { configJson, domainJson, apexName, verificationJson },
    };
  }

  if (configUnknown) {
    // Unknown config: grant nothing new, revoke nothing.
    status = "Unknown Error";
    return {
      status,
      response: { configJson, domainJson, apexName, domainUpdate: null },
    };
  }

  if (configJson.misconfigured) {
    status = "Invalid Configuration";
    domainUpdateResponse = (await setVerified(false)).updated;
    revalidateTag(LINK_DATA_CACHE_TAG, { expire: 0 });
    return {
      status,
      response: {
        configJson,
        domainJson,
        apexName,
        domainUpdate: domainUpdateResponse,
      },
    };
  }

  if (!txtOk) {
    // TXT proof lost: revoke like misconfiguration — serving checks the
    // DB flag, so "Invalid" must not leave a live domain behind.
    status = "Invalid Configuration";
    domainUpdateResponse = (await setVerified(false)).updated;
    revalidateTag(LINK_DATA_CACHE_TAG, { expire: 0 });
    return {
      status,
      response: {
        configJson,
        domainJson,
        apexName,
        domainUpdate: domainUpdateResponse,
      },
    };
  }
  const result = await setVerified(true);
  if (result.outcome === "claimed") {
    // Another organization holds the verified claim for this hostname.
    status = "Conflicting DNS Records";
    return {
      status,
      response: { configJson, domainJson, apexName, domainUpdate: null },
    };
  }
  domainUpdateResponse = result.updated;
  revalidateTag(LINK_DATA_CACHE_TAG, { expire: 0 });

  return {
    status,
    response: {
      configJson,
      domainJson,
      apexName,
      domainUpdate: domainUpdateResponse,
    },
  };
}
