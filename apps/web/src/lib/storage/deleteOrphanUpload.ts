import "server-only";

import { db } from "@hvelv/db";
import type { StorageTarget } from "@hvelv/object-storage";

import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { documentKeyLockKey } from "@/lib/db/lockKeys";
import { isObjectReferenced } from "@/lib/storage/isObjectReferenced";
import type { OrgS3 } from "@/lib/storage/s3Client";
import { isValidS3Key } from "@/lib/storage/s3Key";
import { forgetTusSizes } from "@/lib/storage/tusSize";
import { keyOrgMatches } from "@/lib/utils/awsRegion";

import { deleteFile } from "./delete";

/** Best-effort org-scoped delete; false only when S3 failed, so a sweeper can retry. */
export async function deleteOrphanUpload(opts: {
  organizationId: string;
  key: string | null | undefined;
  label?: string | undefined;
  target?: StorageTarget | undefined;
  orgS3?: OrgS3 | undefined;
}): Promise<boolean> {
  const { organizationId, key } = opts;
  if (!key) return true;

  if (!isValidS3Key(key)) {
    console.warn(
      `[deleteOrphanUpload] Skipping cleanup of unsafe key: ${key.slice(0, 64)}`,
    );
    return true;
  }

  if (!keyOrgMatches(organizationId, key)) {
    return true;
  }

  try {
    // Serialize against concurrent finalizes holding the same key lock:
    // after acquiring it, a referencing row is either committed (visible)
    // or its writer is queued behind us and cannot commit bytes we delete.
    return await db.transaction(async (tx) => {
      await advisoryXactLock(tx, documentKeyLockKey(organizationId, key));
      if (await isObjectReferenced(organizationId, key)) {
        console.warn(
          `[deleteOrphanUpload] Key still referenced by a row; not deleting (${opts.label ?? key.slice(0, 64)}):`,
        );
        return true;
      }
      await forgetTusSizes([key]);
      await deleteFile({
        type: "S3_PATH",
        data: key,
        organizationId,
        ...(opts.target ? { target: opts.target } : {}),
        ...(opts.orgS3 ? { orgS3: opts.orgS3 } : {}),
      });
      return true;
    });
  } catch (error) {
    console.error(
      `[deleteOrphanUpload] Failed to clean up orphaned upload (${opts.label ?? key.slice(0, 64)}):`,
      error,
    );
    return false;
  }
}
