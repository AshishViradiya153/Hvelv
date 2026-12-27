import "server-only";

import { logger, task } from "@trigger.dev/sdk/v3";

import { patchImportJob } from "@/lib/storage/import/jobState";
import { runStorageImportJob } from "@/lib/storage/import/runJobMain";

const TASK_MAX_DURATION_SEC = 60 * 60;

export const importFromS3 = task({
  id: "import-from-s3",
  maxDuration: TASK_MAX_DURATION_SEC,
  concurrency: { total: 2 },
  retry: {
    // A retry re-runs the whole import; the job row is the only state, so a blind retry can duplicate documents.
    // The dispatch is deduplicated by idempotency key instead, and a failed import is restarted by the user.
    maxAttempts: 1,
  },
  run: async (payload: { jobId: string; organizationId: string }, { ctx }) => {
    const { jobId, organizationId } = payload;
    logger.info("[import-from-s3] start", {
      jobId,
      organizationId,
      runId: ctx.run.id,
    });

    const claimed = await patchImportJob({
      jobId,
      organizationId,
      status: "RUNNING",
      triggerRunId: ctx.run.id,
      expectedStatus: "QUEUED",
    });
    if (!claimed) {
      logger.warn("[import-from-s3] job is no longer runnable; skipping", {
        jobId,
        organizationId,
      });
      return { ok: false, skipped: true };
    }

    try {
      await runStorageImportJob({ jobId, organizationId });
      logger.info("[import-from-s3] finished", { jobId, organizationId });
      return { ok: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Import failed";
      logger.error("[import-from-s3] failed", { jobId, message });
      await patchImportJob({
        jobId,
        organizationId,
        status: "FAILED",
        errorMessage: message,
        completed: true,
      });
      throw error;
    }
  },
});
