import "server-only";

import { logger, schedules } from "@trigger.dev/sdk/v3";

import { db } from "@hvelv/db";
import { parseCustomerStorage } from "@hvelv/object-storage";

import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { orgStoragePrefix } from "@/lib/storage/keyPrefix";
import {
  deleteExpiredTusUploads,
  TUS_EXPIRATION_PERIOD_MS,
  type TusSweepSettings,
} from "@/lib/storage/regionStore";
import { getOrgS3 } from "@/lib/storage/s3Client";
import { getS3StorageSettings, hostedRegions } from "@/lib/storage/s3Config";
import { withinSweepBudget } from "@/lib/trigger/utils/sweepDeadline";
import type { JsonObject } from "@/lib/types/jsonValue";

const CRON_MAX_DURATION_SEC = 15 * 60;
const SWEEP_CONCURRENCY = 3;

/** @tus/s3-store never sweeps itself, so deleteExpired() runs per bucket. */
// Cron expressions run in UTC (Trigger.dev default).
export const tusSweep = schedules.task({
  id: "tus-sweep",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "30 3 * * *",
  run: async () => {
    const startedAt = Date.now();
    const withinBudget = () =>
      withinSweepBudget(startedAt, CRON_MAX_DURATION_SEC);

    type SweepTarget = TusSweepSettings & {
      label: string;
      ownedByApp?: boolean | undefined;
    };

    const targets: SweepTarget[] = [];
    const targetKeys = new Set<string>();
    const addTarget = (target: SweepTarget) => {
      // Prefix belongs in the dedupe key: two workspaces sharing one bucket
      // (different org prefixes) must both be swept.
      const key = [
        target.endpoint ?? "",
        target.bucket,
        target.region,
        target.accessKeyId,
        target.prefix ?? "",
      ].join("\0");
      if (targetKeys.has(key)) return;
      targetKeys.add(key);
      targets.push(target);
    };

    for (const region of hostedRegions()) {
      try {
        const cfg = getS3StorageSettings(region);
        addTarget({
          label: `hosted:${cfg.bucket}`,
          ownedByApp: true,
          ...cfg,
        });
      } catch (error) {
        logger.warn("[tus-sweep] Skipping hosted region without full config", {
          region,
          message: error instanceof Error ? error.message : error,
        });
      }
    }

    if (withinBudget()) {
      const credentialRows = await db.query.OrgStorageCredential.findMany({
        columns: { organizationId: true },
      });
      const organizationIds = [
        ...new Set(credentialRows.map((row) => row.organizationId)),
      ];

      for (let i = 0; i < organizationIds.length && withinBudget(); i += 100) {
        const batch = organizationIds.slice(i, i + 100);
        const organizations = await db.query.Organization.findMany({
          columns: { id: true, metadata: true },
          where: { id: { in: batch } },
        });

        for (const organization of organizations) {
          const metadata =
            (organization.metadata as string | JsonObject | null | undefined) ??
            null;
          try {
            // Same parse as the upload path; requires credentialId.
            const customer = parseCustomerStorage(metadata);
            if (!customer?.credentialId) continue;
          } catch {
            continue;
          }

          try {
            const { config } = await getOrgS3(organization.id, undefined, {
              orgMetadata: metadata,
            });
            const prefix = orgStoragePrefix({
              organizationId: organization.id,
              organizationMetadata: metadata,
            });
            addTarget({
              label: `customer:${organization.id}:${config.bucket}`,
              bucket: config.bucket,
              region: config.region,
              accessKeyId: config.accessKeyId,
              secretAccessKey: config.secretAccessKey,
              endpoint: config.endpoint ?? null,
              forcePathStyle: config.forcePathStyle ?? null,
              provider: config.provider,
              prefix: prefix ?? undefined,
            });
          } catch (error) {
            logger.warn(
              "[tus-sweep] Skipping customer bucket that failed to resolve",
              {
                organizationId: organization.id,
                message: error instanceof Error ? error.message : error,
              },
            );
          }
        }
      }
    }

    let sweptBuckets = 0;
    let deletedObjects = 0;

    const results = await mapWithConcurrency(
      targets.slice(),
      SWEEP_CONCURRENCY,
      async (target) => {
        if (!withinBudget()) return null;
        const sweepable = target.ownedByApp || Boolean(target.prefix);
        if (!sweepable) {
          logger.info(
            "[tus-sweep] Skipping customer bucket without a scoped prefix",
            { label: target.label },
          );
          return null;
        }
        try {
          const deleted = await deleteExpiredTusUploads(target);
          logger.info("[tus-sweep] Swept bucket", {
            label: target.label,
            deleted,
          });
          return deleted;
        } catch (error) {
          logger.warn("[tus-sweep] Bucket sweep failed", {
            label: target.label,
            message: error instanceof Error ? error.message : error,
          });
          return -1;
        }
      },
    );

    for (const result of results) {
      if (result === null || result < 0) continue;
      sweptBuckets += 1;
      deletedObjects += result;
    }
    const failedBuckets = results.filter((r) => r === -1).length;

    logger.info("[tus-sweep] Completed", {
      targets: targets.length,
      sweptBuckets,
      failedBuckets,
      deletedObjects,
      expirationPeriodMs: TUS_EXPIRATION_PERIOD_MS,
    });

    return {
      targets: targets.length,
      sweptBuckets,
      failedBuckets,
      deletedObjects,
    };
  },
});
