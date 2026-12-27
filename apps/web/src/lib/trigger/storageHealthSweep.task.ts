/* @license Enterprise */

import "server-only";

import { HeadBucketCommand } from "@aws-sdk/client-s3";
import { logger, schedules } from "@trigger.dev/sdk/v3";

import { db } from "@hvelv/db";
import { parseCustomerStorage } from "@hvelv/object-storage";

import { getPrivateS3Access } from "@/features/billing/server/license";
import { mutateOrgMetadata } from "@/features/organization/server/mutateOrgMetadata";
import { parseOrgMetadata } from "@/features/organization/shared/utils/organizationMetadata";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { parseStorageHealth } from "@/lib/storage/customerMeta";
import { getOrgS3 } from "@/lib/storage/s3Client";
import { withinSweepBudget } from "@/lib/trigger/utils/sweepDeadline";

const CRON_MAX_DURATION_SEC = 10 * 60;
const SWEEP_CONCURRENCY = 5;

/** Daily probe of every customer bucket: revocation/deletion otherwise surface only as upload failures. */
export const storageHealthSweep = schedules.task({
  id: "storage-health-sweep",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "45 3 * * *",
  run: async () => {
    const startedAt = Date.now();
    const withinBudget = () =>
      withinSweepBudget(startedAt, CRON_MAX_DURATION_SEC);

    const credentialRows = await db.query.OrgStorageCredential.findMany({
      columns: { organizationId: true },
    });
    const organizationIds = [
      ...new Set(credentialRows.map((row) => row.organizationId)),
    ];

    let probed = 0;
    let transitions = 0;

    await mapWithConcurrency(
      organizationIds,
      SWEEP_CONCURRENCY,
      async (organizationId) => {
        if (!withinBudget()) return;
        const org = await db.query.Organization.findFirst({
          columns: { id: true, metadata: true },
          where: { id: organizationId },
        });
        if (!org) return;
        const metadata = org.metadata ?? null;
        let customer: ReturnType<typeof parseCustomerStorage>;
        try {
          customer = parseCustomerStorage(metadata);
        } catch {
          return;
        }
        if (!customer?.credentialId) return;
        // Stop probing once entitlement and grace end.
        if (!(await getPrivateS3Access(organizationId)).canRead) return;

        let next: { status: "ok" | "failed"; error?: string };
        try {
          const { client, config } = await getOrgS3(organizationId, undefined, {
            orgMetadata: metadata,
          });
          await client.send(new HeadBucketCommand({ Bucket: config.bucket }));
          next = { status: "ok" };
        } catch (error) {
          next = {
            status: "failed",
            error:
              error instanceof Error
                ? error.message.slice(0, 200)
                : "Storage probe failed",
          };
        }
        probed += 1;

        const previous = parseStorageHealth(parseOrgMetadata(metadata));
        if (previous?.status === next.status) return;

        transitions += 1;
        logger[next.status === "ok" ? "info" : "warn"](
          "[storage-health-sweep] Connected storage health changed",
          {
            organizationId,
            from: previous?.status ?? "unknown",
            to: next.status,
            ...(next.error ? { error: next.error } : {}),
          },
        );
        await mutateOrgMetadata(organizationId, (meta) => {
          meta["storageHealth"] = {
            status: next.status,
            checkedAt: new Date().toISOString(),
            ...(next.error ? { error: next.error } : {}),
          };
        })["catch"]((error: unknown) => {
          logger.warn("[storage-health-sweep] Failed to record health", {
            organizationId,
            message: error instanceof Error ? error.message : String(error),
          });
        });
      },
    );

    logger.info("[storage-health-sweep] Completed", { probed, transitions });
    return { probed, transitions };
  },
});
