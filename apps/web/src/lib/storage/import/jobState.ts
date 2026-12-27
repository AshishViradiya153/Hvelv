import "server-only";

import { and, db, eq, inArray, lt, notInArray } from "@hvelv/db";
import type { StorageImportJobStatus } from "@hvelv/db/enums";
import { storageImportJob } from "@hvelv/db/schema";

import { IMPORT_STALE_JOB_MS } from "./limits";
import { seedImportStats, type ImportJobStats } from "./types";

export { seedImportStats };

export async function patchImportJob(args: {
  jobId: string;
  organizationId: string;
  status?: StorageImportJobStatus | undefined;
  stats?: ImportJobStats | undefined;
  errorMessage?: string | null | undefined;
  triggerRunId?: string | null | undefined;
  completed?: boolean | undefined;
  cancelled?: boolean | undefined;
  expectedStatus?: StorageImportJobStatus | undefined;
}): Promise<boolean> {
  const terminalGuard = args.status
    ? [
        notInArray(storageImportJob.status, [
          "COMPLETED",
          "FAILED",
          "CANCELLED",
        ]),
      ]
    : [];

  const result = await db
    .update(storageImportJob)
    .set({
      ...(args.status ? { status: args.status } : {}),
      ...(args.stats ? { stats: args.stats } : {}),
      ...(args.errorMessage !== undefined
        ? { errorMessage: args.errorMessage }
        : {}),
      ...(args.triggerRunId !== undefined
        ? { triggerRunId: args.triggerRunId }
        : {}),
      ...(args.completed ? { completedAt: new Date() } : {}),
      ...(args.cancelled !== undefined ? { cancelled: args.cancelled } : {}),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(storageImportJob.id, args.jobId),
        eq(storageImportJob.organizationId, args.organizationId),
        ...(args.expectedStatus
          ? [eq(storageImportJob.status, args.expectedStatus)]
          : []),
        ...terminalGuard,
      ),
    );

  return (result.rowCount ?? 0) > 0;
}

export async function isImportCancelled(
  jobId: string,
  organizationId: string,
): Promise<boolean> {
  const row = await db.query.storageImportJob.findFirst({
    columns: { cancelled: true },
    where: { id: jobId, organizationId },
  });
  return Boolean(row?.cancelled);
}

/** A stuck queued job blocks the org's next import, since only one import may be active. */
export async function failStaleImportJobs(args: {
  organizationId?: string | undefined;
  staleAfterMs?: number | undefined;
}): Promise<number> {
  const staleAfter = args.staleAfterMs ?? IMPORT_STALE_JOB_MS;
  const cutoff = new Date(Date.now() - staleAfter);
  const rows = await db
    .update(storageImportJob)
    .set({
      status: "FAILED",
      cancelled: true,
      errorMessage: "This import stopped responding and was marked failed.",
      completedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        ...(args.organizationId
          ? [eq(storageImportJob.organizationId, args.organizationId)]
          : []),
        inArray(storageImportJob.status, ["QUEUED", "RUNNING"]),
        lt(storageImportJob.updatedAt, cutoff),
      ),
    )
    .returning({ id: storageImportJob.id });
  return rows.length;
}

export async function cancelActiveImportJobs(args: {
  organizationId: string;
  reason: string;
}): Promise<number> {
  const now = new Date();
  const queued = await db
    .update(storageImportJob)
    .set({
      cancelled: true,
      status: "CANCELLED",
      errorMessage: args.reason,
      completedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(storageImportJob.organizationId, args.organizationId),
        eq(storageImportJob.status, "QUEUED"),
      ),
    );
  const running = await db
    .update(storageImportJob)
    .set({
      cancelled: true,
      errorMessage: args.reason,
      updatedAt: now,
    })
    .where(
      and(
        eq(storageImportJob.organizationId, args.organizationId),
        eq(storageImportJob.status, "RUNNING"),
      ),
    );
  return (queued.rowCount ?? 0) + (running.rowCount ?? 0);
}
