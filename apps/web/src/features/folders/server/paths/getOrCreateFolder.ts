import "server-only";

import { db, type DbOrTx } from "@hvelv/db";

import { ApiError } from "@/lib/api/errors";
import { defined } from "@/lib/defined";
import { normalizeFolderPath } from "@/lib/utils/upload/paths";

import {
  createFolderPathsInContext,
  type BulkFolderScope,
} from "./createFolderPaths";

export async function getOrCreateFolderFromPath(
  organizationId: string,
  ownerId: string,
  relativePath: string | null | undefined,
  uploadedByViewerId?: string | null,
  tagIds?: string[] | undefined,
  baseParentId?: string | null,
  client?: DbOrTx,
): Promise<string | null> {
  return ensureScopedFolder(
    { kind: "library", organizationId },
    ownerId,
    relativePath,
    uploadedByViewerId,
    tagIds,
    baseParentId,
    client,
  );
}

/** Personal-space variant: folds live in the owner's private tree. */
export async function ensurePersonalFolder(
  organizationId: string,
  ownerId: string,
  relativePath: string | null | undefined,
  uploadedByViewerId?: string | null,
  tagIds?: string[] | undefined,
  baseParentId?: string | null,
  client?: DbOrTx,
): Promise<string | null> {
  return ensureScopedFolder(
    { kind: "personal", organizationId, ownerId },
    ownerId,
    relativePath,
    uploadedByViewerId,
    tagIds,
    baseParentId,
    client,
  );
}

async function ensureScopedFolder(
  scope: BulkFolderScope,
  ownerId: string,
  relativePath: string | null | undefined,
  uploadedByViewerId?: string | null,
  tagIds?: string[] | undefined,
  baseParentId?: string | null,
  client?: DbOrTx,
): Promise<string | null> {
  if (!relativePath?.trim()) return null;
  const normalized = normalizeFolderPath(relativePath);
  if (!normalized) return null;
  const run = async (tx: DbOrTx) => {
    const result = await createFolderPathsInContext(tx, scope, {
      paths: [normalized],
      ownerId,
      uploadedByViewerId: uploadedByViewerId ?? null,
      tagIds,
      reuseExisting: true,
      baseParentId: baseParentId ?? null,
    });
    if (result.failed.length > 0) {
      const fail =
        result.failed.find((f) => f.path === normalized) ??
        defined(result.failed[0]);
      throw new ApiError({ code: "bad_request", message: fail.error });
    }
    const id = result.folderByPath.get(normalized);
    if (!id)
      throw new ApiError({
        code: "bad_request",
        message: `Failed to create or find folder: ${normalized}`,
      });
    return id;
  };
  return client ? run(client) : db.transaction(run);
}
