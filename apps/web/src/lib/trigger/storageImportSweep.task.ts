import "server-only";

import { logger, schedules } from "@trigger.dev/sdk/v3";

import { failStaleImportJobs } from "@/lib/storage/import/jobState";

const CRON_MAX_DURATION_SEC = 5 * 60;

/** Unpicked QUEUED jobs block the next import; the sweep makes them retryable.
 * Window must exceed the 1h maxDuration. Cron runs in UTC. */
export const storageImportSweep = schedules.task({
  id: "storage-import-sweep",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "*/30 * * * *",
  run: async () => {
    // No organizationId: sweep every org's stale jobs.
    const failed = await failStaleImportJobs({});
    logger.info("[storage-import-sweep] Completed", { failed });
    return { failed };
  },
});
