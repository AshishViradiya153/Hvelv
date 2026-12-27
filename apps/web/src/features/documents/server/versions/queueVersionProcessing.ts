import "server-only";

import { and, db, eq, inArray, lt, or, sql } from "@hvelv/db";
import { DocumentVersion } from "@hvelv/db/schema";

import {
  orgRegionForOrganization,
  queueAudioProcessing,
  queueDocsConversion,
  queuePdfProcessing,
  queueTaskBatch,
  queueVideoProcessing,
  type TaskId,
} from "@/features/documents/server/processing/queueTask";
import { isEffectiveDownloadOnly } from "@/lib/constants/fileTypes";
import {
  MAX_PROCESSING_ATTEMPTS,
  PROCESSING_LEASE_MS,
} from "@/lib/constants/processing";
import { scheduleAfterResponse } from "@/lib/webhooks/scheduleAfterResponse";

export { MAX_PROCESSING_ATTEMPTS };

/** Single dispatch point; callers must propagate failure or versions stay PENDING when the trigger is lost. */
export async function queueVersionProcessing(opts: {
  versionId: string;
  type: string | null;
  contentType: string | null;
  fileSize: number | null;
  downloadOnly?: boolean | undefined;
}): Promise<boolean> {
  // The type→task mapping lives in resolveProcessingTaskId; dispatch on it so
  // the two can never disagree about which versions need processing.
  switch (await resolveProcessingTaskId(opts)) {
    case "process-pdf-pages":
      return queuePdfProcessing(opts.versionId);
    case "convert-docs-to-pdf":
      return queueDocsConversion(opts.versionId);
    case "process-video":
      return queueVideoProcessing(opts.versionId);
    case "process-audio":
      return queueAudioProcessing(opts.versionId);
    case "unzip-upload":
    case null:
    default:
      return true;
  }
}

export async function resolveProcessingTaskId(opts: {
  versionId: string;
  type: string | null;
  contentType: string | null;
  fileSize: number | null;
}): Promise<TaskId | null> {
  if (isEffectiveDownloadOnly(opts)) return null;

  if (opts.type === "pdf" || opts.contentType === "application/pdf") {
    return "process-pdf-pages";
  }
  if (opts.type === "docs" || opts.type === "slides") {
    return "convert-docs-to-pdf";
  }
  if (opts.type === "video" || opts.contentType?.startsWith("video/")) {
    return "process-video";
  }
  if (opts.type === "audio" || opts.contentType?.startsWith("audio/")) {
    return "process-audio";
  }
  return null;
}

export async function claimVersionForProcessing(
  versionId: string,
): Promise<number | null> {
  const reclaimBefore = new Date(Date.now() - PROCESSING_LEASE_MS);
  const claimed = await db
    .update(DocumentVersion)
    .set({
      processingStatus: "PROCESSING",
      processingError: null,
      processingAttempts: sql`${DocumentVersion.processingAttempts} + 1`,
    })
    .where(
      and(
        eq(DocumentVersion.id, versionId),
        or(
          inArray(DocumentVersion.processingStatus, ["PENDING", "FAILED"]),
          and(
            eq(DocumentVersion.processingStatus, "PROCESSING"),
            lt(DocumentVersion.updatedAt, reclaimBefore),
          ),
        ),
        // Terminal rows (attempts exhausted) never re-claim: the retry
        // action rejects them before any new task is queued.
        lt(DocumentVersion.processingAttempts, MAX_PROCESSING_ATTEMPTS),
      ),
    )
    .returning({ attempts: DocumentVersion.processingAttempts });
  return claimed[0]?.attempts ?? null;
}

/** Offers a UI retry when a trigger cannot be queued, avoiding a silent infinite "processing…". */
export async function markVersionQueuingFailed(
  versionId: string,
  error: unknown,
): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  console.error("[version-queue] queue failed:", versionId, message);
  let updated: { id: string }[] = [];
  try {
    // Never clobber a run that a partially-accepted batch already claimed:
    // only PENDING/FAILED rows are still waiting to start.
    updated = await db
      .update(DocumentVersion)
      .set({
        processingStatus: "FAILED",
        processingError:
          "Failed to queue processing. Click retry to try again.",
      })
      .where(
        and(
          eq(DocumentVersion.id, versionId),
          inArray(DocumentVersion.processingStatus, ["PENDING", "FAILED"]),
        ),
      )
      .returning({ id: DocumentVersion.id });
  } catch {
    // never let a status-write failure mask the queue error
  }
  if (updated.length > 0) queueDocumentProcessingFailed(versionId, 0);
}

/** Post-response alert once a version reaches FAILED, keyed to its attempt. */
function queueDocumentProcessingFailed(
  versionId: string,
  attempt: number,
): void {
  void scheduleAfterResponse(async () => {
    const row = await db.query.DocumentVersion.findFirst({
      columns: { originalFileName: true, processingStatus: true },
      where: { id: versionId },
      with: {
        document: {
          columns: { id: true, name: true, organizationId: true },
        },
      },
    });
    const doc = row?.document;
    if (!doc || row.processingStatus !== "FAILED") return;
    const { emit, notifyDocumentProcessingFailed } =
      await import("@/features/notifications/server");
    await emit("document:processing-failed", () =>
      notifyDocumentProcessingFailed({
        organizationId: doc.organizationId,
        documentId: doc.id,
        documentName: doc.name || row.originalFileName || "Document",
        versionId,
        attempt,
      }),
    );
  });
}

/** True while this attempt still owns the version; re-checked before uploading derived
 * blobs so a superseded zombie cannot overwrite the winner's objects. */
export async function isVersionClaimHeld(
  versionId: string,
  claimedAttempt: number,
): Promise<boolean> {
  const row = await db.query.DocumentVersion.findFirst({
    columns: { processingAttempts: true, processingStatus: true },
    where: { id: versionId },
  });
  return (
    row?.processingAttempts === claimedAttempt &&
    row.processingStatus === "PROCESSING"
  );
}

export async function markVersionCompleted(
  versionId: string,
  extra: Partial<typeof DocumentVersion.$inferInsert>,
  claimedAttempt: number,
): Promise<void> {
  await db
    .update(DocumentVersion)
    .set({
      ...extra,
      processingStatus: "COMPLETED",
      processingError: null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(DocumentVersion.id, versionId),
        eq(DocumentVersion.processingStatus, "PROCESSING"),
        eq(DocumentVersion.processingAttempts, claimedAttempt),
      ),
    );
}

export async function markVersionFailed(
  versionId: string,
  error: unknown,
  claimedAttempt?: number,
  opts?: { terminal?: boolean | undefined },
): Promise<void> {
  const safeMessage = error instanceof Error ? error.message : String(error);
  console.error("[version-processing] failed:", versionId, safeMessage);
  let updated: { id: string }[] = [];
  try {
    updated = await db
      .update(DocumentVersion)
      .set({
        processingStatus: "FAILED",
        // Terminal declines (page/byte limits) keep their real reason and
        // exhaust attempts so a guaranteed failure cannot be retried again.
        processingError: opts?.terminal
          ? safeMessage
          : "The file could not be processed. Click retry to try again.",
        ...(opts?.terminal
          ? { processingAttempts: MAX_PROCESSING_ATTEMPTS }
          : {}),
        updatedAt: new Date(),
      })
      .where(
        claimedAttempt == null
          ? eq(DocumentVersion.id, versionId)
          : and(
              eq(DocumentVersion.id, versionId),
              eq(DocumentVersion.processingStatus, "PROCESSING"),
              eq(DocumentVersion.processingAttempts, claimedAttempt),
            ),
      )
      .returning({ id: DocumentVersion.id });
  } catch {
    // never let a status-write failure mask the run error
  }
  if (updated.length > 0) {
    queueDocumentProcessingFailed(versionId, claimedAttempt ?? 0);
  }
}

export type VersionProcessingInput = {
  versionId: string;
  type: string | null;
  contentType: string | null;
  fileSize: number | null;
};

/** Only these run in the org's Trigger region; audio/video use the default. */
const REGIONAL_TASKS: ReadonlySet<TaskId> = new Set([
  "process-pdf-pages",
  "convert-docs-to-pdf",
]);

/** One Trigger call per type for the whole batch, single org-region read; failures marked FAILED for retry. */
async function queueVersionProcessingBatch(
  versions: readonly VersionProcessingInput[],
  opts: { organizationId?: string | undefined } = {},
): Promise<void> {
  if (versions.length === 0) return;

  const byTask = new Map<TaskId, string[]>();
  for (const version of versions) {
    const taskId = await resolveProcessingTaskId(version);
    if (!taskId) continue;
    const ids = byTask.get(taskId) ?? [];
    ids.push(version.versionId);
    byTask.set(taskId, ids);
  }
  if (byTask.size === 0) return;

  const region = opts.organizationId
    ? await orgRegionForOrganization(opts.organizationId)
    : undefined;

  for (const [taskId, versionIds] of byTask) {
    const outcome = await queueTaskBatch({
      id: taskId,
      versionIds,
      region: REGIONAL_TASKS.has(taskId) ? region : undefined,
    });
    if (outcome.failed.length > 0) {
      await Promise.all(
        outcome.failed.map((versionId) =>
          markVersionQueuingFailed(
            versionId,
            new Error("Queue dispatch failed"),
          ),
        ),
      );
    }
  }
}

/** Dispatch after the response is sent so upload latency never pays for a remote Trigger.dev round trip. */
export async function queueAfterResponse(
  versions: readonly VersionProcessingInput[],
  opts: { organizationId?: string | undefined } = {},
): Promise<void> {
  if (versions.length === 0) return;
  await scheduleAfterResponse(() =>
    queueVersionProcessingBatch(versions, opts),
  );
}
