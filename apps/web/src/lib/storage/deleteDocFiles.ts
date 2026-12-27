import "server-only";

import { db } from "@hvelv/db";
import type { StorageTarget } from "@hvelv/object-storage";

import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { advisoryXactLockMany } from "@/lib/db/advisoryLock";
import { documentKeyLockKey } from "@/lib/db/lockKeys";
import { deleteFile } from "@/lib/storage/delete";
import { indexKey } from "@/lib/storage/pdfSearchIndexKey";
import { targetForVersionRow } from "@/lib/storage/versionKey";

import { isObjectReferencedMany } from "./isObjectReferenced";

/** Original, transcoded, and page keys; EXTERNAL URIs are no-ops. */
export type DocStorage = {
  storageType: Parameters<typeof deleteFile>[0]["type"];
  originalFilePath: string | null;
  externalUri: string | null;
  versions?:
    | Array<{
        storageType: Parameters<typeof deleteFile>[0]["type"];
        originalFilePath: string | null;
        externalUri: string | null;
        transcodedFilePath?: string | null | undefined;
        convertedPdfPath?: string | null | undefined;
        pages?: Array<{ originalPath: string | null }> | undefined;
        /** Creation-time stamp; deletes must hit the stamped bucket. */
        bucket?: string | null | undefined;
        region?: string | null | undefined;
        provider?: string | null | undefined;
        endpoint?: string | null | undefined;
        credentialId?: string | null | undefined;
        keyPrefix?: string | null | undefined;
        forcePathStyle?: boolean | null | undefined;
      }>
    | undefined;
};

/** A 10k-page document yields 10k keys; keep only this many deletes in flight. */
const DELETE_CONCURRENCY = 8;
/** Keys locked (and deleted) per transaction: bounded so the advisory locks
 *  and the open transaction never span an unbounded key set. */
const LOCK_BATCH = 64;

export type DocDeletionJob = {
  type: "S3_PATH" | "EXTERNAL";
  data: string;
  target?: StorageTarget | undefined;
};

/** One job per storage key: a version's stamped target beats the untargeted
 *  document-level duplicate, so the delete hits the bucket the bytes are in. */
export function collectDocDeletionJobs(docs: DocStorage[]): DocDeletionJob[] {
  const jobs = new Map<string, DocDeletionJob>();
  const enqueue = (job: DocDeletionJob): void => {
    const existing = jobs.get(job.data);
    if (!existing || (!existing.target && job.target)) jobs.set(job.data, job);
  };
  const searchIndexKeys = new Map<string, StorageTarget | undefined>();

  for (const doc of docs) {
    if (doc.originalFilePath) {
      enqueue({
        type: doc.storageType,
        data: doc.originalFilePath,
      });
    }

    for (const version of doc.versions ?? []) {
      const target = targetForVersionRow(version);
      if (version.originalFilePath) {
        enqueue({
          type: version.storageType,
          data: version.originalFilePath,
          target,
        });
      }
      // Transcodes go to S3 even for Vercel-Blob originals.
      if (version.transcodedFilePath?.trim()) {
        enqueue({
          type: "S3_PATH",
          data: version.transcodedFilePath,
          target,
        });
      }
      if (version.convertedPdfPath?.trim()) {
        enqueue({ type: "S3_PATH", data: version.convertedPdfPath, target });
      }
      for (const page of version.pages ?? []) {
        if (page.originalPath?.trim()) {
          const searchIndexKey = indexKey(page.originalPath);
          if (searchIndexKey && !searchIndexKeys.has(searchIndexKey)) {
            searchIndexKeys.set(searchIndexKey, target);
          }

          enqueue({ type: "S3_PATH", data: page.originalPath, target });
        }
      }
    }
  }

  for (const [key, target] of searchIndexKeys) {
    enqueue({ type: "S3_PATH", data: key, target });
  }
  return [...jobs.values()];
}

export async function deleteDocFiles(
  organizationId: string,
  docs: DocStorage[],
): Promise<{ error?: string | undefined }> {
  if (docs.length === 0) return {};

  // Rows go before files; never delete a still-referenced object. The key
  // advisory lock (shared with upload finalization) covers check+delete, so a
  // referencing row is committed (visible) or queued behind us.
  const allJobs = collectDocDeletionJobs(docs);
  const rejected: unknown[] = [];
  for (let start = 0; start < allJobs.length; start += LOCK_BATCH) {
    const batch = allJobs.slice(start, start + LOCK_BATCH);
    // Sorted: lock acquisition order must be identical across concurrent runs.
    const lockKeys = batch
      .map((job) => documentKeyLockKey(organizationId, job.data))
      .sort();
    const results = await db.transaction(async (tx) => {
      await advisoryXactLockMany(tx, lockKeys);
      const referenced = await isObjectReferencedMany(
        organizationId,
        batch.map((job) => job.data),
        tx,
      );
      return mapWithConcurrency(
        batch.filter((job) => !referenced.has(job.data)),
        DELETE_CONCURRENCY,
        async (job) => {
          try {
            await deleteFile({
              type: job.type,
              data: job.data,
              organizationId,
              ...(job.target ? { target: job.target } : {}),
            });
            return { ok: true as const };
          } catch (reason) {
            return { ok: false as const, reason };
          }
        },
      );
    });
    for (const result of results) {
      if (!result.ok) rejected.push(result.reason);
    }
  }

  if (rejected.length > 0) {
    for (const reason of rejected) {
      console.error("deleteDocFiles failed:", reason);
    }
    return {
      error:
        "Failed to delete one or more document files from storage. Aborting database deletion.",
    };
  }

  return {};
}
