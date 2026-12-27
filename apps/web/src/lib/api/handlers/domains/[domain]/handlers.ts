import { bumpDocumentLinkCounts } from "@/features/documents/server/service/documentCounters";
import {
  LINK_DATA_CACHE_TAG,
  revalidateOrgLinkData,
} from "@/features/links/server/status/cacheTags";

import "server-only";

import { revalidateTag } from "next/cache";
import { NextRequest } from "next/server";
import { waitUntil } from "@vercel/functions";

import { and, db, eq, inArray } from "@hvelv/db";
import { Domain, Link } from "@hvelv/db/schema";
import { normalizeDomain } from "@hvelv/shared/lib/domain";

import { assertFeatureAllowed } from "@/features/billing/server/assertPlanLimit";
import {
  addDomainToVercel,
  getDomainOrThrow,
  markDomainAsDeleted,
  transformDomain,
  validateDomain,
} from "@/lib/api/customDomains";
import { ApiError } from "@/lib/api/errors";
import {
  assertDomainManagePermission,
  type DomainActorArgs,
} from "@/lib/api/handlers/domains/handlers";
import type { RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";
import { emitAudit } from "@/lib/audit/emitAudit";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { isUniqueViolation } from "@/lib/db/pgDriverError";
import { andAll } from "@/lib/db/sqlPredicates";
import { deleteStoredWatermarkImage } from "@/lib/utils/watermark/watermarkImageUpload";
import { updateDomainSchema } from "@/lib/validation/domainValidations";
import { emitWebhook } from "@/lib/webhooks/emit";

interface DomainRouteParams extends RouteParams {
  domain: string;
}

export async function getDomainCore(
  _request: NextRequest,
  args: DomainActorArgs,
  params: DomainRouteParams,
) {
  const domain = await getDomainOrThrow({
    organizationId: args.organizationId,
    domain: params.domain,
  });

  return domain;
}

export async function updateDomainCore(
  request: NextRequest,
  args: DomainActorArgs,
  params: DomainRouteParams,
) {
  assertDomainManagePermission(args);
  const body = await readJsonBody(request);
  const data = updateDomainSchema.parse(body);

  const existingDomainRecord = await getDomainOrThrow({
    organizationId: args.organizationId,
    domain: params.domain,
  });

  const domain = existingDomainRecord.slug;

  // Canonical apex form (www-stripped), matching storage/resolution.
  const canonicalSlug = data.slug ? normalizeDomain(data.slug) : undefined;
  const domainUpdated = canonicalSlug !== undefined && canonicalSlug !== domain;

  // Guards run before any mutation: a rejected rename must change nothing.
  if (data.archived === true && data.primary === true) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "An archived domain cannot be primary. Restore it first.",
    });
  }
  if (data.primary === true) {
    if (existingDomainRecord.archived) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: "Archived domains cannot be made primary.",
      });
    }
    if (!existingDomainRecord.verified || domainUpdated) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: "Verify the domain before making it primary.",
      });
    }
  }
  if (data.archived === false && existingDomainRecord.archived) {
    // Unarchiving restores serving potential; same entitlement as create.
    await assertFeatureAllowed(
      args.organizationId,
      "docLinkDomain",
      "Custom link domains require the Pro plan. Upgrade to use them.",
    );
  }

  let cleaned: string | undefined;
  if (domainUpdated && data.slug) {
    const validDomain = await validateDomain(
      data.slug,
      existingDomainRecord.id,
    );
    if (validDomain.error && validDomain.code) {
      throw new ApiError({
        code: validDomain.code,
        message: validDomain.error,
      });
    }

    cleaned = canonicalSlug;

    // Re-check entitlement on rename: a lapsed plan must not keep Vercel slots.
    await assertFeatureAllowed(
      args.organizationId,
      "docLinkDomain",
      "Custom link domains require the Pro plan. Upgrade to use them.",
    );

    const vercelResponse = await addDomainToVercel(cleaned);
    if (vercelResponse.error) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: vercelResponse.error.message,
      });
    }
    const targetSlug = cleaned;
    try {
      await db.transaction(async (tx) => {
        await advisoryXactLock(tx, `domain:primary:${args.organizationId}`);
        // Same-org duplicate guard (create parity) inside the lock.
        const dualForm = await tx.query.Domain.findFirst({
          columns: { id: true },
          where: {
            organizationId: args.organizationId,
            slug: targetSlug,
            id: { ne: existingDomainRecord.id },
          },
        });
        if (dualForm) {
          throw new ApiError({
            code: "conflict",
            message: "This domain already exists in your organization.",
          });
        }
        const renamed = await tx
          .update(Domain)
          .set({ slug: targetSlug, verified: false, primary: false })
          .where(
            and(
              eq(Domain.organizationId, args.organizationId),
              eq(Domain.slug, domain),
            ),
          )
          .returning({ id: Domain.id });
        if (renamed.length === 0) {
          throw new ApiError({
            code: "not_found",
            message: "Domain not found",
          });
        }
      });
    } catch (error) {
      // The new slug was registered on Vercel before the DB write; a
      // failed rename must not orphan that slot.
      const { removeDomainFromVercel } =
        await import("@/lib/api/customDomains");
      await removeDomainFromVercel(cleaned).catch(() => undefined);
      if (error instanceof ApiError) throw error;
      if (isUniqueViolation(error)) {
        throw new ApiError({
          code: "conflict",
          message: "Domain is already in use.",
        });
      }
      throw error;
    }

    waitUntil(
      (async () => {
        const { removeDomainFromVercel } =
          await import("@/lib/api/customDomains");
        await removeDomainFromVercel(domain);
      })().catch((error: unknown) => {
        console.error("Failed to remove domain from Vercel:", error);
      }),
    );
  }

  const slugForLookup = domainUpdated && cleaned ? cleaned : domain;

  // Single-primary invariant: promoting one clears the rest atomically.
  if (data.primary !== undefined) {
    await db.transaction(async (tx) => {
      await advisoryXactLock(tx, `domain:primary:${args.organizationId}`);
      if (data.primary) {
        // Re-assert under the lock: archive/revoke may have raced the
        // pre-tx guard above.
        const fresh = await tx.query.Domain.findFirst({
          columns: { archived: true, verified: true },
          where: {
            organizationId: args.organizationId,
            id: existingDomainRecord.id,
          },
        });
        if (!fresh || fresh.archived || !fresh.verified) {
          throw new ApiError({
            code: "unprocessable_entity",
            message: fresh?.archived
              ? "Archived domains cannot be made primary."
              : "Verify the domain before making it primary.",
          });
        }
        await tx
          .update(Domain)
          .set({ primary: false })
          .where(
            andAll(
              eq(Domain.organizationId, args.organizationId),
              eq(Domain.primary, true),
            ),
          );
      }
      const promoted = await tx
        .update(Domain)
        .set({ primary: data.primary })
        .where(
          andAll(
            eq(Domain.organizationId, args.organizationId),
            eq(Domain.slug, slugForLookup),
            // Re-asserted in the write itself: an archive/revoke landing
            // after the re-read must not leave an archived primary.
            ...(data.primary
              ? [eq(Domain.archived, false), eq(Domain.verified, true)]
              : []),
          ),
        )
        .returning({ id: Domain.id });
      if (data.primary && promoted.length === 0) {
        throw new ApiError({
          code: "unprocessable_entity",
          message: "Verify the domain before making it primary.",
        });
      }
    });
  }

  // Primary-only patches return below without reaching the update emit.
  if (
    data.primary !== undefined &&
    data.primary !== existingDomainRecord.primary
  ) {
    await emitAudit(
      {
        organizationId: args.organizationId,
        action: "DOMAIN_PRIMARY_CHANGED",
        actor: args.auditActor,
        targets: [
          {
            type: "domain",
            id: existingDomainRecord.id,
            metadata: { name: slugForLookup },
          },
        ],
      },
      "domain-primary-changed",
    );
  }

  const patch = {
    ...(domainUpdated && cleaned && { slug: cleaned }),
    ...(data.archived !== undefined && { archived: data.archived }),
    // Archived rows keep no live verified claim or primary flag.
    ...(data.archived === true && { verified: false, primary: false }),
    // Only an actual unarchive transition clears verified; re-sending
    // archived:false for an active domain must not silently unverify it.
    ...(data.archived === false &&
      existingDomainRecord.archived && { verified: false }),
    ...(data.expiredUrl !== undefined && { expiredUrl: data.expiredUrl }),
    ...(data.notFoundUrl !== undefined && { notFoundUrl: data.notFoundUrl }),
  };

  if (Object.keys(patch).length === 0) {
    // Slug rename / primary promotion above already mutated resolution
    // inputs even when no patch fields remain.
    if (domainUpdated || data.primary !== undefined) {
      revalidateTag(LINK_DATA_CACHE_TAG, { expire: 0 });
    }
    const current = await getDomainOrThrow({
      organizationId: args.organizationId,
      domain: slugForLookup,
    });
    return current;
  }

  const [updatedDomainRecord] = await db
    .update(Domain)
    .set({ ...patch, updatedAt: new Date() })
    .where(
      andAll(
        eq(Domain.organizationId, args.organizationId),
        eq(Domain.slug, slugForLookup),
        // Unarchive verified-clear fires only if the row is STILL
        // archived at write time (stale-snapshot race guard).
        ...(data.archived === false && existingDomainRecord.archived
          ? [eq(Domain.archived, true)]
          : []),
      ),
    )
    .returning();

  if (!updatedDomainRecord) {
    throw new ApiError({
      code: "not_found",
      message: "Domain not found",
    });
  }

  revalidateTag(LINK_DATA_CACHE_TAG, { expire: 0 });

  await emitAudit(
    {
      organizationId: args.organizationId,
      action: "DOMAIN_UPDATED",
      actor: args.auditActor,
      targets: [
        {
          type: "domain",
          id: updatedDomainRecord.id,
          metadata: { name: updatedDomainRecord.slug },
        },
      ],
    },
    "domain-updated",
  );
  return transformDomain(updatedDomainRecord);
}

export async function deleteDomainCore(
  _request: NextRequest,
  args: DomainActorArgs,
  params: DomainRouteParams,
) {
  assertDomainManagePermission(args);
  const domain = await getDomainOrThrow({
    organizationId: args.organizationId,
    domain: params.domain,
  });

  const domainId = domain.id;
  const domainSlug = domain.slug;
  const wasPrimary = domain.primary;
  const organizationId = args.organizationId;
  async function purgeDomain(): Promise<void> {
    try {
      const domainRecord = await db.query.Domain.findFirst({
        where: { id: domainId },
      });

      if (!domainRecord) {
        console.warn(`Domain ${domainSlug} not found. Skipping deletion...`);
        return;
      }

      if (domainRecord.organizationId !== organizationId) {
        console.warn(
          `Domain ${domainSlug} organization mismatch. Skipping deletion...`,
        );
        return;
      }

      if (!domainRecord.archived) {
        console.warn(
          `Domain ${domainSlug} is not archived. Skipping deletion (may have been unarchived).`,
        );
        return;
      }

      if (wasPrimary) {
        // Locked reassign: re-query inside the tx so a concurrent
        // promotion cannot produce a second primary (partial unique).
        await db.transaction(async (tx) => {
          await advisoryXactLock(tx, `domain:primary:${organizationId}`);
          const otherDomain = await tx.query.Domain.findFirst({
            where: {
              organizationId,
              id: { ne: domainId },
              archived: false,
              verified: true,
            },
            orderBy: { createdAt: "asc" },
          });
          if (!otherDomain) return;
          await tx
            .update(Domain)
            .set({ primary: false })
            .where(
              andAll(
                eq(Domain.organizationId, organizationId),
                eq(Domain.primary, true),
              ),
            );
          await tx
            .update(Domain)
            .set({ primary: true })
            .where(eq(Domain.id, otherDomain.id));
          console.warn(
            `Reassigned primary domain from ${domainSlug} to ${otherDomain.slug}`,
          );
        });
      }

      let hasMoreLinks = true;
      const batchSize = 100;
      let totalDeleted = 0;

      while (hasMoreLinks) {
        const links = await db.query.Link.findMany({
          columns: {
            id: true,
            documentId: true,
            agreementDocumentId: true,
            isArchived: true,
            watermarkConfigJson: true,
          },
          where: { domainId, organizationId },
          limit: batchSize,
          orderBy: { createdAt: "desc" },
        });

        if (links.length === 0) {
          hasMoreLinks = false;
          break;
        }

        await Promise.all(
          links
            .map(
              (link) =>
                (
                  link.watermarkConfigJson as {
                    image?: { url?: string | undefined } | undefined;
                  } | null
                )?.image,
            )
            .filter((image): image is { url?: string | undefined } =>
              Boolean(image?.url),
            )
            .map((image) => deleteStoredWatermarkImage(image, organizationId)),
        );

        // Delete + counter bump in one tx (crash drifts otherwise). Deltas
        // from a fresh in-tx read: a concurrent retarget must decrement the
        // doc pointed at NOW. Active links only; agreement counts separately.
        await db.transaction(async (tx) => {
          const linkIds = links.map((link) => link.id);
          // Serialize against concurrent retarget/archive (same per-link
          // advisory lock as updateLinkCore) before reading deltas.
          for (const lid of [...linkIds].sort()) {
            await advisoryXactLock(tx, `link:update:${organizationId}:${lid}`);
          }
          const current = await tx.query.Link.findMany({
            columns: {
              id: true,
              documentId: true,
              agreementDocumentId: true,
              isArchived: true,
            },
            where: {
              id: { in: linkIds },
              organizationId,
            },
          });
          const deltas = new Map<string, number>();
          for (const link of current) {
            if (link.isArchived) continue;
            if (link.documentId) {
              deltas.set(
                link.documentId,
                (deltas.get(link.documentId) ?? 0) - 1,
              );
            }
            if (
              link.agreementDocumentId &&
              link.agreementDocumentId !== link.documentId
            ) {
              deltas.set(
                link.agreementDocumentId,
                (deltas.get(link.agreementDocumentId) ?? 0) - 1,
              );
            }
          }
          await tx
            .delete(Link)
            .where(
              andAll(
                eq(Link.organizationId, organizationId),
                inArray(Link.id, linkIds),
              ),
            );
          await bumpDocumentLinkCounts(tx, deltas, organizationId);
        });

        totalDeleted += links.length;
        console.warn(
          `Deleted ${links.length} links for domain ${domainSlug} (total: ${totalDeleted})`,
        );

        if (links.length < batchSize) {
          hasMoreLinks = false;
        }
      }

      const remainingLinks = await db.$count(
        Link,
        and(
          eq(Link.domainId, domainId),
          eq(Link.organizationId, organizationId),
        ),
      );

      if (remainingLinks > 0) {
        console.warn(
          `Domain ${domainSlug} still has ${remainingLinks} links remaining. This should not happen.`,
        );
        return;
      }

      await db
        .delete(Domain)
        .where(
          andAll(
            eq(Domain.id, domainId),
            eq(Domain.organizationId, organizationId),
          ),
        );

      console.warn(
        `Successfully deleted domain ${domainSlug} and ${totalDeleted} links`,
      );

      // Links were deleted AFTER the initial revalidation; payloads
      // repopulated in between must not outlive the deletion.
      revalidateOrgLinkData(organizationId);
    } catch (error) {
      console.error(
        `Error deleting domain ${domainSlug} and links asynchronously:`,
        error,
      );
    }
  }

  // Repeat DELETE resumes the idempotent purge (a crashed first purge
  // must not strand links/the archived row forever); no second webhook/audit.
  if (domain.archived) {
    await purgeDomain();
    // Same shape as the first DELETE: the documented response is the slug.
    return { slug: domainSlug };
  }

  // Emit BEFORE the archive flip, uncaught: a failed emit 500s and the
  // retry DELETE re-emits (seeded dedupe) instead of hitting the archived
  // branch, which never re-emits.
  await emitWebhook({
    tx: db,
    organizationId,
    eventIdSeed: `domain-deleted:${domainId}`,
    operation: { object: "domain", action: "deleted" },
    record: {
      organization_id: organizationId,
      domain: { id: domainId, slug: domainSlug },
    },
    userId: args.userId,
  });

  // Stored slug, not the raw route param: slug-exact updates would miss
  // the row for www/case variants that getDomainOrThrow resolves.
  await markDomainAsDeleted({
    domain: domainSlug,
    organizationId: args.organizationId,
  });

  await emitAudit(
    {
      organizationId,
      action: "DOMAIN_DELETED",
      actor: args.auditActor,
      targets: [
        { type: "domain", id: domainId, metadata: { name: domainSlug } },
      ],
    },
    "domain-deleted",
  );

  revalidateTag(LINK_DATA_CACHE_TAG, { expire: 0 });

  waitUntil(purgeDomain());

  return { slug: domainSlug };
}
