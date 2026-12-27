/* @license Enterprise */

import { logger, task } from "@trigger.dev/sdk/v3";

import {
  asc,
  db,
  eq,
  gt,
  inArray,
  isNotNull,
  type DocumentStorageType,
} from "@hvelv/db";
import {
  AgreementResponse,
  document,
  Organization,
  User,
} from "@hvelv/db/schema";
import {
  parseCustomerStorage,
  type StorageTarget,
} from "@hvelv/object-storage";

import { cancelOnOrgDelete } from "@/features/billing/server/subscriptions/stripe/customers/cancelOnOrgDelete";
import { removeDomainFromVercel } from "@/lib/api/customDomains/removeDomainFromVercel";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { andAll } from "@/lib/db/sqlPredicates";
import { detachOrg } from "@/lib/deletion/detachOrg";
import type { OrganizationTaskPayload } from "@/lib/deletion/types";
import { deleteFile, purgeStoragePrefix } from "@/lib/storage/delete";
import { deleteImage } from "@/lib/storage/imageStore";
import { orgStoragePrefix } from "@/lib/storage/keyPrefix";
import { indexKey } from "@/lib/storage/pdfSearchIndexKey";
import {
  fromFields,
  targetFingerprint,
  targetForPath,
} from "@/lib/storage/storageTarget";
import { targetForVersionRow } from "@/lib/storage/versionKey";

const TASK_MAX_DURATION_SEC = 900;

function scheduleStorageDelete(
  jobs: Array<() => Promise<void>>,
  dedupe: Set<string>,
  organizationId: string,
  storageType: DocumentStorageType,
  path: string | null | undefined,
  target?: StorageTarget | undefined,
  opts?: { allowLegacyExportKey?: boolean | undefined },
): void {
  const trimmed = path?.trim();
  if (!trimmed) return;
  const key = `${storageType}\0${trimmed}\0${target ? targetFingerprint(target) : ""}`;
  if (dedupe.has(key)) return;
  dedupe.add(key);
  // Lazy thunk: the eager deleteFile only fires when the bounded worker picks it up.
  jobs.push(() =>
    deleteFile({
      type: storageType,
      data: trimmed,
      organizationId,
      ...(target ? { target } : {}),
      ...(opts?.allowLegacyExportKey ? { allowLegacyExportKey: true } : {}),
    }),
  );
}

/** R2 images are deleted by their public URL, not a storage key. */
function scheduleImageDelete(
  jobs: Array<() => Promise<void>>,
  dedupe: Set<string>,
  organizationId: string,
  path: string | null | undefined,
): void {
  const trimmed = path?.trim();
  if (!trimmed) return;
  if (dedupe.has(trimmed)) return;
  dedupe.add(trimmed);
  jobs.push(() =>
    deleteImage(trimmed, { expectedOrganizationId: organizationId }),
  );
}

export const deleteOrganization = task({
  id: "delete-organization",
  maxDuration: TASK_MAX_DURATION_SEC,
  retry: { maxAttempts: 3 },
  run: async (payload: OrganizationTaskPayload) => {
    const { organizationId, requestedByUserId } = payload;

    const organization = await db.query.Organization.findFirst({
      where: { id: organizationId },
      columns: {
        logo: true,
        metadata: true,
      },
      with: {
        OrgSubscriptions: {
          columns: { stripeCustomerId: true },
        },
      },
    });

    if (!organization) {
      logger.warn("Organization not found for background delete", {
        organizationId,
        requestedByUserId,
      });
      return { skipped: true, reason: "not_found" as const };
    }

    const subscription = organization.OrgSubscriptions ?? null;

    const [domains, stripeCancel] = await Promise.all([
      db.query.Domain.findMany({
        where: { organizationId },
        columns: { slug: true },
      }),
      cancelOnOrgDelete(
        organizationId,
        subscription?.stripeCustomerId ?? null,
        {
          abortIfLive: requestedByUserId === "system-trial-retention",
        },
      ),
    ]);
    logger.info("Stripe subscription cancel on org delete", {
      organizationId,
      result: stripeCancel,
    });
    if (stripeCancel === "live_subscription") {
      // Someone recovered the org after the purge check: never delete a
      // paying customer.
      logger.warn("Retention purge aborted: live subscription", {
        organizationId,
      });
      return { skipped: true, reason: "live_subscription" as const };
    }
    // Detach only after Stripe cancellation succeeds; a failed task then keeps
    // membership intact so the org can still be reached and retried.
    await detachOrg(organizationId);

    const dedupe = new Set<string>();
    let failedStorageDeletions = 0;
    // Run thunks through the bounded worker per batch: neither the row
    // graph nor the closure list is ever materialized whole for large orgs.
    const flushJobs = async (jobs: Array<() => Promise<void>>) => {
      if (jobs.length === 0) return;
      const results = await mapWithConcurrency(jobs, 25, async (job) => {
        try {
          await job();
          return true;
        } catch {
          return false;
        }
      });
      failedStorageDeletions += results.filter((ok) => !ok).length;
    };
    const scheduleBatch = async (
      collect: (jobs: Array<() => Promise<void>>) => void,
    ) => {
      const jobs: Array<() => Promise<void>> = [];
      collect(jobs);
      await flushJobs(jobs);
    };
    // Keyset paging over one org-scoped table; consume runs per batch.
    const forEachBatch = async <Row extends { id: string }>(
      fetchBatch: (afterId: string | null) => Promise<Row[]>,
      consume: (rows: Row[]) => Promise<void>,
    ) => {
      let cursor: string | null = null;
      for (;;) {
        const rows = await fetchBatch(cursor);
        if (rows.length === 0) break;
        await consume(rows);
        cursor = rows[rows.length - 1]?.id ?? null;
        if (rows.length < 500) break;
      }
    };
    await scheduleBatch((jobs) =>
      scheduleImageDelete(jobs, dedupe, organizationId, organization.logo),
    );

    await forEachBatch(
      (afterId) =>
        db.query.Link.findMany({
          where: {
            RAW: (t) =>
              afterId
                ? andAll(
                    eq(t.organizationId, organizationId),
                    gt(t.id, afterId),
                  )
                : eq(t.organizationId, organizationId),
          },
          columns: { id: true, metaImage: true, metaFavicon: true },
          orderBy: (t) => asc(t.id),
          limit: 500,
        }),
      async (rows) => {
        await scheduleBatch((jobs) => {
          for (const link of rows) {
            scheduleImageDelete(jobs, dedupe, organizationId, link.metaImage);
            scheduleImageDelete(jobs, dedupe, organizationId, link.metaFavicon);
          }
        });
      },
    );

    await forEachBatch(
      (afterId) =>
        db.query.BrandKit.findMany({
          where: {
            RAW: (t) =>
              afterId
                ? andAll(
                    eq(t.organizationId, organizationId),
                    gt(t.id, afterId),
                  )
                : eq(t.organizationId, organizationId),
          },
          columns: { id: true, logo: true, banner: true },
          orderBy: (t) => asc(t.id),
          limit: 500,
        }),
      async (rows) => {
        await scheduleBatch((jobs) => {
          for (const kit of rows) {
            scheduleImageDelete(jobs, dedupe, organizationId, kit.logo);
            scheduleImageDelete(jobs, dedupe, organizationId, kit.banner);
          }
        });
      },
    );

    await forEachBatch(
      (afterId) =>
        db.query.LinkPreset.findMany({
          where: {
            RAW: (t) =>
              afterId
                ? andAll(
                    eq(t.organizationId, organizationId),
                    gt(t.id, afterId),
                  )
                : eq(t.organizationId, organizationId),
          },
          columns: { id: true, metaImage: true, metaFavicon: true },
          orderBy: (t) => asc(t.id),
          limit: 500,
        }),
      async (rows) => {
        await scheduleBatch((jobs) => {
          for (const preset of rows) {
            scheduleImageDelete(jobs, dedupe, organizationId, preset.metaImage);
            scheduleImageDelete(
              jobs,
              dedupe,
              organizationId,
              preset.metaFavicon,
            );
          }
        });
      },
    );

    await forEachBatch(
      (afterId) =>
        db.query.BulkDownloadArchive.findMany({
          where: {
            RAW: (t) =>
              afterId
                ? andAll(
                    eq(t.organizationId, organizationId),
                    gt(t.id, afterId),
                    isNotNull(t.zipKey),
                  )
                : andAll(
                    eq(t.organizationId, organizationId),
                    isNotNull(t.zipKey),
                  ),
          },
          columns: {
            id: true,
            zipKey: true,
            bucket: true,
            region: true,
            provider: true,
            endpoint: true,
            credentialId: true,
            keyPrefix: true,
            forcePathStyle: true,
          },
          orderBy: (t) => asc(t.id),
          limit: 500,
        }),
      async (rows) => {
        await scheduleBatch((jobs) => {
          for (const archive of rows) {
            scheduleStorageDelete(
              jobs,
              dedupe,
              organizationId,
              "S3_PATH",
              archive.zipKey,
              fromFields(archive),
              // Pre-fix exports sit at the bucket root, outside the org prefix.
              { allowLegacyExportKey: true },
            );
          }
        });
      },
    );

    // Purge the whole export subtree in a customer bucket: rows only cover
    // objects they still point at, and there is no lifecycle rule there.
    // Legacy root `exports/` keys are handled by the row loop above.
    if (parseCustomerStorage(organization.metadata)) {
      try {
        const basePrefix =
          orgStoragePrefix({
            organizationId,
            organizationMetadata: organization.metadata,
          }) ?? `${organizationId}/`;
        const exportPrefix = `${basePrefix}exports/`;
        const purged = await purgeStoragePrefix({
          organizationId,
          target: targetForPath({
            organizationId,
            organizationMetadata: organization.metadata,
          }),
          prefix: exportPrefix,
        });
        logger.info("Customer-bucket export prefix purged", {
          organizationId,
          ...purged,
        });
      } catch (error) {
        logger.error("Failed to purge customer-bucket export prefix", {
          organizationId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    // Storage paths before DB cascade drops the rows. Documents paginate by
    // id; each batch loads only its versions+pages, schedules, and drains.
    await forEachBatch(
      (afterId) =>
        db.query.document.findMany({
          where: {
            RAW: (t) =>
              afterId
                ? andAll(
                    eq(t.organizationId, organizationId),
                    gt(t.id, afterId),
                  )
                : eq(t.organizationId, organizationId),
          },
          columns: { id: true },
          orderBy: (t) => asc(t.id),
          limit: 500,
        }),
      async (docRows) => {
        const documents = await db.query.document.findMany({
          where: { id: { in: docRows.map((d) => d.id) } },
          columns: {
            id: true,
            storageType: true,
            originalFilePath: true,
            externalUri: true,
          },
          with: {
            DocumentVersions: {
              columns: {
                storageType: true,
                originalFilePath: true,
                externalUri: true,
                transcodedFilePath: true,
                convertedPdfPath: true,
                bucket: true,
                region: true,
                provider: true,
                endpoint: true,
                credentialId: true,
                keyPrefix: true,
                forcePathStyle: true,
              },
              with: {
                pages: {
                  columns: { originalPath: true },
                },
              },
            },
          },
        });
        await scheduleBatch((jobs) => {
          for (const doc of documents) {
            if (
              doc.originalFilePath &&
              (doc.storageType === "S3_PATH" || !doc.externalUri)
            ) {
              scheduleStorageDelete(
                jobs,
                dedupe,
                organizationId,
                doc.storageType,
                doc.originalFilePath,
              );
            }
            for (const version of doc.DocumentVersions) {
              const versionTarget = targetForVersionRow(version);
              if (
                version.originalFilePath &&
                (version.storageType === "S3_PATH" || !version.externalUri)
              ) {
                scheduleStorageDelete(
                  jobs,
                  dedupe,
                  organizationId,
                  version.storageType,
                  version.originalFilePath,
                  versionTarget,
                );
              }
              if (version.transcodedFilePath?.trim()) {
                scheduleStorageDelete(
                  jobs,
                  dedupe,
                  organizationId,
                  "S3_PATH",
                  version.transcodedFilePath,
                  versionTarget,
                );
              }
              if (version.convertedPdfPath?.trim()) {
                scheduleStorageDelete(
                  jobs,
                  dedupe,
                  organizationId,
                  "S3_PATH",
                  version.convertedPdfPath,
                  versionTarget,
                );
              }
              for (const pageRow of version.pages) {
                if (pageRow.originalPath?.trim()) {
                  scheduleStorageDelete(
                    jobs,
                    dedupe,
                    organizationId,
                    "S3_PATH",
                    pageRow.originalPath,
                    versionTarget,
                  );
                  const searchIndexKey = indexKey(pageRow.originalPath);
                  if (searchIndexKey) {
                    scheduleStorageDelete(
                      jobs,
                      dedupe,
                      organizationId,
                      "S3_PATH",
                      searchIndexKey,
                      versionTarget,
                    );
                  }
                }
              }
            }
          }
        });
      },
    );

    if (failedStorageDeletions > 0) {
      // Delete rows anyway: orphaned objects are reclaimable by key prefix,
      // rows pointing at missing objects are not.
      logger.error(
        `Failed to delete ${failedStorageDeletions} file(s) from storage during organization deletion; continuing with database deletion`,
        { organizationId },
      );
    }

    await mapWithConcurrency(domains, 5, async (domain) => {
      try {
        await removeDomainFromVercel(domain.slug);
      } catch (error) {
        logger.error(
          "Failed to remove custom domain from Vercel during org delete",
          {
            organizationId,
            domain: domain.slug,
            error: error instanceof Error ? error.message : String(error),
          },
        );
      }
    });

    // AgreementResponse.documentId/versionId are ON DELETE RESTRICT, so
    // acceptance rows must go before the org cascade deletes documents.
    await db
      .delete(AgreementResponse)
      .where(
        inArray(
          AgreementResponse.documentId,
          db
            .select({ id: document.id })
            .from(document)
            .where(eq(document.organizationId, organizationId)),
        ),
      );

    // Org first, atomically with machine users: dataRoom.ownerId RESTRICTs
    // User deletes, so users-first wedges when a machine user owns a room.
    await db.transaction(async (tx) => {
      await tx.delete(Organization).where(eq(Organization.id, organizationId));
      await tx
        .delete(User)
        .where(eq(User.machineOrganizationId, organizationId));
    });

    // Re-run the Stripe cancel after the hard delete: a checkout completed mid-delete may have landed
    // a live subscription since. The webhook orphan guard covers late events; this closes the rest.
    await cancelOnOrgDelete(
      organizationId,
      subscription?.stripeCustomerId ?? null,
    ).catch((error: unknown) => {
      logger.error("Post-delete Stripe cancel failed", {
        organizationId,
        error: error instanceof Error ? error.message : String(error),
      });
      return "skipped" as const;
    });

    logger.info("Organization deleted in background", {
      organizationId,
      requestedByUserId,
    });

    return { deleted: true as const, organizationId };
  },
});
