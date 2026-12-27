import { logger, schedules } from "@trigger.dev/sdk/v3";

import { and, db, eq, sql } from "@hvelv/db";
import { Domain } from "@hvelv/db/schema";
import { normalizeDomain } from "@hvelv/shared/lib/domain";

import { revalidateLinks } from "@/features/links/server/status/cacheTags";
import { domainTxtMatches } from "@/lib/api/customDomains/domainTxtToken";
import { verifiedClaimHeldByOther } from "@/lib/api/customDomains/domainValidation";
import { decideDomainVerification } from "@/lib/api/customDomains/domainVerificationDecision";
import { getConfigResponse } from "@/lib/api/customDomains/getConfigResponse";
import { getDomainResponse } from "@/lib/api/customDomains/getDomainResponse";
import { handleDomainUpdates } from "@/lib/api/customDomains/handleDomainUpdates";
import { verifyDomain } from "@/lib/api/customDomains/verifyDomain";
import { emitAudit } from "@/lib/audit/emitAudit";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { isUniqueViolation } from "@/lib/db/pgDriverError";
import { isVercel } from "@/lib/env/envAccessors";

const CRON_MAX_DURATION_SEC = 15 * 60;

const invalidSinceOnDeny = sql`CASE WHEN ${Domain.verified} THEN now() ELSE ${Domain.invalidSince} END`;

// Cron expressions run in UTC (Trigger.dev default).
export const verifyDomains = schedules.task({
  id: "verify-domains",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "0 0 * * *",
  run: async (payload) => {
    logger.info("Starting domain verification cron job", {
      timestamp: payload.timestamp,
      lastTimestamp: payload.lastTimestamp,
    });

    // Self-hosted installs have no Vercel project to verify against;
    // running anyway would flip every domain unverified, then delete them.
    if (!isVercel()) {
      logger.info("Vercel not configured; skipping domain verification");
      return {
        timestamp: payload.timestamp,
        total: 0,
        successful: 0,
        failed: 0,
        results: [] as never[],
      };
    }

    const reservedDomains = ["hvelv.io"];
    const startedAt = Date.now();
    let totalProcessed = 0;
    let successful = 0;
    let failed = 0;
    let lastBatchResults: Array<unknown> = [];

    // Drain in batches of 30 until empty or budget: lastChecked advances
    // per row, so batches progress through the table (one pass).
    for (;;) {
      if (Date.now() - startedAt > (CRON_MAX_DURATION_SEC - 60) * 1000) break;

      const domains = await db.query.Domain.findMany({
        // One pass per run: rows checked in this run (lastChecked >= start)
        // must not re-enter and refill every batch until the budget burns.
        where: {
          slug: { notIn: reservedDomains },
          archived: false,
          lastChecked: { lt: new Date(startedAt) },
        },
        columns: {
          id: true,
          slug: true,
          verified: true,
          primary: true,
          createdAt: true,
          organizationId: true,
        },
        orderBy: { lastChecked: "asc" },
        limit: 30,
      });

      logger.info(`Processing ${domains.length} domains for verification`);

      const results = await Promise.allSettled(
        domains.map(async (domain) => {
          const { slug, verified, primary, createdAt, id, organizationId } =
            domain;

          try {
            const [initialDomainJson, configJson] = await Promise.all([
              getDomainResponse(slug),
              getConfigResponse(slug),
            ]);
            const domainJson = initialDomainJson;

            // Same grant rules as the manual verify handler: unknown
            // upstream state changes nothing, never grants from errors.
            const configUnknown =
              Boolean((configJson as { error?: unknown }).error) ||
              configJson.misconfigured === undefined;
            let verificationVerified: boolean | undefined;
            if (!domainJson.error && !domainJson.verified) {
              const verificationJson = await verifyDomain(slug);
              verificationVerified = verificationJson.verified === true;
            }
            const rawDecision = decideDomainVerification({
              domainError: Boolean(domainJson.error),
              domainVerified: domainJson.verified,
              verificationVerified,
              configUnknown,
              misconfigured: configJson.misconfigured,
              conflictsNonEmpty: (configJson.conflicts?.length ?? 0) > 0,
            });
            // Ownership TXT proof (see domainTxtToken): failed proof
            // blocks grants, and revokes rows that already hold verified.
            const decision =
              rawDecision === "grant" && !(await domainTxtMatches({ id, slug }))
                ? verified
                  ? "revoke"
                  : "keep"
                : rawDecision;

            let newVerified =
              decision === "grant"
                ? true
                : decision === "revoke"
                  ? false
                  : verified;
            let domainResponse: typeof Domain.$inferSelect | undefined;
            try {
              if (decision === "grant") {
                // Serialize per canonical slug + cross-form check inside
                // the lock so apex/www races cannot both grant.
                [domainResponse] = await db.transaction(async (tx) => {
                  await advisoryXactLock(
                    tx,
                    `domain:claim:${normalizeDomain(slug)}`,
                  );
                  if (await verifiedClaimHeldByOther(slug, id, tx)) {
                    newVerified = false;
                  }
                  const granted = await tx
                    .update(Domain)
                    .set({
                      verified: newVerified,
                      invalidSince: newVerified ? null : invalidSinceOnDeny,
                      lastChecked: new Date(),
                      updatedAt: new Date(),
                    })
                    // Grant only applies to the slug that was checked:
                    // a concurrent rename must not inherit the grant.
                    .where(
                      and(
                        eq(Domain.id, id),
                        eq(Domain.slug, slug),
                        eq(Domain.archived, false),
                      ),
                    )
                    .returning();
                  if (granted.length > 0) return granted;
                  newVerified = false;
                  return tx
                    .update(Domain)
                    .set({
                      verified: false,
                      invalidSince: invalidSinceOnDeny,
                      lastChecked: new Date(),
                      updatedAt: new Date(),
                    })
                    .where(eq(Domain.id, id))
                    .returning();
                });
              } else {
                // Slug/archived precondition (as grants): a mid-flight
                // rename must not inherit this snapshot's verified.
                const kept = await db
                  .update(Domain)
                  .set({
                    verified: newVerified,
                    invalidSince: newVerified ? null : invalidSinceOnDeny,
                    lastChecked: new Date(),
                    updatedAt: new Date(),
                  })
                  .where(
                    and(
                      eq(Domain.id, id),
                      eq(Domain.slug, slug),
                      eq(Domain.archived, false),
                    ),
                  )
                  .returning();
                if (kept.length > 0) {
                  [domainResponse] = kept;
                } else {
                  newVerified = false;
                  [domainResponse] = await db
                    .update(Domain)
                    .set({
                      verified: false,
                      invalidSince: invalidSinceOnDeny,
                      lastChecked: new Date(),
                      updatedAt: new Date(),
                    })
                    .where(eq(Domain.id, id))
                    .returning();
                }
              }
            } catch (error) {
              if (decision === "grant" && isUniqueViolation(error)) {
                // Another org won the verified claim: stay unverified and
                // advance lastChecked so this row cannot squat a cron slot.
                newVerified = false;
                [domainResponse] = await db
                  .update(Domain)
                  .set({
                    verified: false,
                    invalidSince: invalidSinceOnDeny,
                    lastChecked: new Date(),
                    updatedAt: new Date(),
                  })
                  .where(eq(Domain.id, id))
                  .returning();
              } else {
                throw error;
              }
            }

            const changed = newVerified !== verified;

            // A verified flip changes whether links on this domain resolve
            // at all; drop their cached payloads instead of serving the
            // pre-flip resolution until TTL.
            if (changed) {
              // Audit before cache revalidation: a revalidate failure must
              // not lose the transition row (next sweep sees no change).
              await emitAudit(
                {
                  organizationId,
                  action: newVerified ? "DOMAIN_VERIFIED" : "DOMAIN_REVOKED",
                  actor: { id: "system", name: "system", type: "SYSTEM" },
                  targets: [{ type: "domain", id, metadata: { name: slug } }],
                },
                newVerified ? "domain-verified" : "domain-revoked",
              );
              const affected = await db.query.Link.findMany({
                columns: { id: true },
                where: { domainId: id },
              });
              for (let i = 0; i < affected.length; i += 500) {
                await revalidateLinks(
                  db,
                  affected.slice(i, i + 500).map((row) => row.id),
                );
              }
              if (newVerified) {
                const { emit, notifyDomainVerified } =
                  await import("@/features/notifications/server");
                await emit("domain:verified", () =>
                  notifyDomainVerified(organizationId, slug),
                );
              }
            }

            try {
              // Unknown upstream (outage/rate-limit): skip upkeep so a bad
              // day cannot age domains into reminder/deletion flows.
              if (decision !== "unknown") {
                await handleDomainUpdates({
                  domain: slug,
                  createdAt,
                  verified: newVerified,
                  primary,
                  changed,
                  organizationId,
                });
              }
            } catch (error) {
              logger.error(`Error handling domain updates for ${slug}`, {
                error: error instanceof Error ? error.message : "Unknown error",
              });
            }

            logger.info(`Domain ${slug} verification complete`, {
              previousStatus: verified,
              currentStatus: newVerified,
              changed,
            });

            return {
              domain: {
                id,
                slug,
                verified,
                primary,
                createdAt,
              },
              previousStatus: verified,
              currentStatus: newVerified,
              changed,
              domainUpdate: domainResponse,
            };
          } catch (error) {
            // Advance lastChecked even on failure: a poison row must not
            // occupy a daily slot (ordered by lastChecked asc) forever.
            await db
              .update(Domain)
              .set({ lastChecked: new Date() })
              .where(eq(Domain.id, id))
              .catch(() => undefined);
            logger.error(`Error verifying domain ${slug}`, {
              error: error instanceof Error ? error.message : "Unknown error",
            });
            throw error;
          }
        }),
      );
      totalProcessed += domains.length;
      successful += results.filter((r) => r.status === "fulfilled").length;
      failed += results.filter((r) => r.status === "rejected").length;
      if (domains.length > 0) {
        lastBatchResults = results.map((r) => {
          if (r.status === "fulfilled") return r.value;
          const reason: unknown = r.reason;
          return {
            error: reason instanceof Error ? reason.message : String(reason),
          };
        });
      }
      if (domains.length < 30) break;
    }

    logger.info("Domain verification cron job completed", {
      total: totalProcessed,
      successful,
      failed,
    });

    return {
      timestamp: payload.timestamp,
      total: totalProcessed,
      successful,
      failed,
      results: lastBatchResults,
    };
  },
});
