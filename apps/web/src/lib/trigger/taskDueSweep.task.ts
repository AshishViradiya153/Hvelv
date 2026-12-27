import {
  notifyTasksDueBatch,
  notifyTasksOverdueBatch,
} from "@/features/notifications/server/emitters/board/tasks";
import { emit } from "@/features/notifications/server/emitters/run";
import { defined } from "@/lib/defined";

import "server-only";

import { logger, schedules } from "@trigger.dev/sdk/v3";

import { and, db, inArray, isNull, lte, sql } from "@hvelv/db";
import { dataRoomBoardItem } from "@hvelv/db/schema";

import { withinSweepBudget } from "@/lib/trigger/utils/sweepDeadline";

import { keysetCursorCondition, sweepKeyset } from "./utils/keysetSweep";

const CRON_MAX_DURATION_SEC = 5 * 60;
const BATCH_SIZE = 500;
const DAY_MS = 24 * 60 * 60 * 1000;
// Cron expressions run in UTC (Trigger.dev default).
export const taskDueSweep = schedules.task({
  id: "task-due-sweep",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "0 8 * * *",
  run: async () => {
    const now = new Date();
    const startedAt = Date.now();
    const withinBudget = () =>
      withinSweepBudget(startedAt, CRON_MAX_DURATION_SEC);
    // Keyset pagination: a plain LIMIT always re-reads the same first rows,
    // so the tail of a large board was never notified.
    const due = await sweepKeyset({
      batchSize: BATCH_SIZE,
      withinBudget,
      fetchBatch: (cursor) =>
        db
          .select({ id: dataRoomBoardItem.id, at: dataRoomBoardItem.dueAt })
          .from(dataRoomBoardItem)
          .where(
            and(
              isNull(dataRoomBoardItem.archivedAt),
              inArray(dataRoomBoardItem.status, ["OPEN", "IN_PROGRESS"]),
              sql`${dataRoomBoardItem.dueAt} IS NOT NULL AND ${dataRoomBoardItem.dueAt} > ${now} AND ${dataRoomBoardItem.dueAt} <= ${new Date(now.getTime() + DAY_MS)}`,
              keysetCursorCondition(
                dataRoomBoardItem.dueAt,
                dataRoomBoardItem.id,
                cursor,
              ),
            ),
          )
          .orderBy(dataRoomBoardItem.dueAt, dataRoomBoardItem.id)
          .limit(BATCH_SIZE),
      handle: async (batch) => {
        const dueItems = batch
          .filter((b) => b.at)
          .map((b) => ({ id: b.id, dueAt: defined(b.at) }));
        if (dueItems.length === 0) return 0;
        // Log label only — dedupe happens inside notifyTasksDueBatch.
        return (await emit(`task:due:${dueItems[0]?.id}:batch`, () =>
          notifyTasksDueBatch(dueItems),
        ))
          ? dueItems.length
          : 0;
      },
    });

    const overdue = await sweepKeyset({
      batchSize: BATCH_SIZE,
      withinBudget,
      fetchBatch: (cursor) =>
        db
          .select({ id: dataRoomBoardItem.id, at: dataRoomBoardItem.dueAt })
          .from(dataRoomBoardItem)
          .where(
            and(
              isNull(dataRoomBoardItem.archivedAt),
              inArray(dataRoomBoardItem.status, ["OPEN", "IN_PROGRESS"]),
              lte(dataRoomBoardItem.dueAt, now),
              keysetCursorCondition(
                dataRoomBoardItem.dueAt,
                dataRoomBoardItem.id,
                cursor,
              ),
            ),
          )
          .orderBy(dataRoomBoardItem.dueAt, dataRoomBoardItem.id)
          .limit(BATCH_SIZE),
      handle: async (batch) => {
        const overdueIds = batch.map((b) => b.id);
        // Log label only — dedupe happens inside the notifier.
        return (await emit(`task:overdue:${overdueIds[0]}:batch`, () =>
          notifyTasksOverdueBatch(overdueIds, now),
        ))
          ? overdueIds.length
          : 0;
      },
    });

    logger.info("[task-due-sweep] Completed", { due, overdue });
    return { due, overdue };
  },
});
