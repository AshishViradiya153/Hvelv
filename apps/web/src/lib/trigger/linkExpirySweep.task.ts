import { emit } from "@/features/notifications/server/emitters/run";
import {
  notifyLinksExpiredBatch,
  notifyLinksExpiringBatch,
} from "@/features/notifications/server/emitters/shared/links";

import "server-only";

import { logger, schedules } from "@trigger.dev/sdk/v3";

import { and, db, eq, sql } from "@hvelv/db";
import { Link } from "@hvelv/db/schema";

import { withinSweepBudget } from "@/lib/trigger/utils/sweepDeadline";

import { keysetCursorCondition, sweepKeyset } from "./utils/keysetSweep";

const CRON_MAX_DURATION_SEC = 5 * 60;
const BATCH_SIZE = 500;
const WINDOW_MS = 3 * 24 * 60 * 60 * 1000;
const EXPIRED_LOOKBACK_MS = 30 * 24 * 60 * 60 * 1000;

async function loadLinkRows(batch: Array<{ id: string }>) {
  // Slim columns only: the sweep never needs secrets (password, allow/deny
  // lists, watermark json) — don't load them into the cron at all.
  const full = await db.query.Link.findMany({
    columns: {
      id: true,
      name: true,
      organizationId: true,
      dataRoomId: true,
      expiresAt: true,
      isArchived: true,
      isActive: true,
    },
    where: { id: { in: batch.map((b) => b.id) } },
    with: { Organization: { columns: { slug: true } } },
  });
  return full.flatMap((l) =>
    l.organizationId
      ? [
          {
            id: l.id,
            name: l.name,
            organizationId: l.organizationId,
            dataRoomId: l.dataRoomId,
            expiresAt: l.expiresAt,
            slug: l.Organization?.slug ?? null,
            isArchived: l.isArchived,
            isActive: l.isActive,
          },
        ]
      : [],
  );
}

// Cron expressions run in UTC (Trigger.dev default).
export const linkExpirySweep = schedules.task({
  id: "link-expiry-sweep",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "0 9 * * *",
  run: async () => {
    const now = new Date();
    const startedAt = Date.now();
    const withinBudget = () =>
      withinSweepBudget(startedAt, CRON_MAX_DURATION_SEC);

    // Keyset pagination: a plain LIMIT always re-reads the same first rows,
    // so links past the first batch never got their notice.
    const warned = await sweepKeyset({
      batchSize: BATCH_SIZE,
      withinBudget,
      fetchBatch: (cursor) =>
        db
          .select({ id: Link.id, at: Link.expiresAt })
          .from(Link)
          .where(
            and(
              eq(Link.isArchived, false),
              eq(Link.isActive, true),
              sql`${Link.expiresAt} IS NOT NULL AND ${Link.expiresAt} > ${now} AND ${Link.expiresAt} <= ${new Date(now.getTime() + WINDOW_MS)}`,
              keysetCursorCondition(Link.expiresAt, Link.id, cursor),
            ),
          )
          .orderBy(Link.expiresAt, Link.id)
          .limit(BATCH_SIZE),
      handle: async (batch) => {
        const rows = await loadLinkRows(batch);
        // Log label only — dedupe happens inside the notifier.
        return (await emit(`link:expiring:${batch[0]?.id}:batch`, () =>
          notifyLinksExpiringBatch(rows),
        ))
          ? rows.length
          : 0;
      },
    });

    // Bounded lookback: downtime misses fire, scan stays finite.
    const closed = await sweepKeyset({
      batchSize: BATCH_SIZE,
      withinBudget,
      fetchBatch: (cursor) =>
        db
          .select({ id: Link.id, at: Link.expiresAt })
          .from(Link)
          .where(
            and(
              eq(Link.isArchived, false),
              sql`${Link.expiresAt} IS NOT NULL AND ${Link.expiresAt} <= ${now} AND ${Link.expiresAt} > ${new Date(now.getTime() - EXPIRED_LOOKBACK_MS)}`,
              keysetCursorCondition(Link.expiresAt, Link.id, cursor),
            ),
          )
          .orderBy(Link.expiresAt, Link.id)
          .limit(BATCH_SIZE),
      handle: async (batch) => {
        const rows = await loadLinkRows(batch);
        // Log label only — dedupe happens inside the notifier.
        return (await emit(`link:expired:${batch[0]?.id}:batch`, () =>
          notifyLinksExpiredBatch(rows),
        ))
          ? rows.length
          : 0;
      },
    });

    logger.info("[link-expiry-sweep] Completed", { warned, closed });
    return { warned, closed };
  },
});
