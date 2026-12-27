import "server-only";

import { db, sql, type SQL } from "@hvelv/db";

/** Minimal executor shape shared by db and transaction clients. */
export type FolderWalkExecutor = {
  execute: (query: SQL) => Promise<unknown>;
};

/** Stops a parent cycle. */
const MAX_DEPTH = 64;

function spaceSql(dataRoomId: string | null): {
  anchor: ReturnType<typeof sql>;
  step: ReturnType<typeof sql>;
} {
  return dataRoomId
    ? {
        anchor: sql`"dataRoomId" = ${dataRoomId} AND "spaceType" = 'DATAROOM'`,
        step: sql`n."dataRoomId" = ${dataRoomId} AND n."spaceType" = 'DATAROOM'`,
      }
    : {
        anchor: sql`"spaceType" = 'LIBRARY'`,
        step: sql`n."spaceType" = 'LIBRARY'`,
      };
}

function existsOk(result: unknown): boolean {
  const row = (
    result as { rows?: Array<{ ok?: boolean | undefined }> | undefined }
  ).rows?.[0];
  return Boolean(row?.ok);
}

/** True if `folderId` is the dest folder or a descendant. */
export async function folderInDestTree(opts: {
  organizationId: string;
  folderId: string;
  destinationFolderId: string;
  dataRoomId: string | null;
  /** Caller's transaction when the verdict must hold at commit time. */
  client?: FolderWalkExecutor | undefined;
}): Promise<boolean> {
  if (opts.folderId === opts.destinationFolderId) return true;
  const space = spaceSql(opts.dataRoomId);
  const result = await (opts.client ?? db).execute(sql`
    WITH RECURSIVE up AS (
      SELECT id, "parentId", 0 AS depth
      FROM node
      WHERE id = ${opts.folderId}
        AND "organizationId" = ${opts.organizationId}
        AND ${space.anchor}
        AND "nodeType" = 'FOLDER'
        AND "status" = 'active'
      UNION ALL
      SELECT n.id, n."parentId", u.depth + 1
      FROM node n
      JOIN up u ON n.id = u."parentId"
      WHERE n."organizationId" = ${opts.organizationId}
        AND ${space.step}
        AND n."nodeType" = 'FOLDER'
        AND n."status" = 'active'
        AND u.depth < ${MAX_DEPTH}
    )
    SELECT EXISTS(
      SELECT 1 FROM up WHERE id = ${opts.destinationFolderId}
    ) AS ok
  `);
  return existsOk(result);
}

/** True if this folder, or an ancestor, was created by the viewer. */
export async function isViewerOwnedFolderAncestry(opts: {
  organizationId: string;
  parentId: string | null;
  uploadedByViewerId: string | null;
  viewerId: string;
  dataRoomId: string | null;
  client?: FolderWalkExecutor | undefined;
}): Promise<boolean> {
  if (opts.uploadedByViewerId === opts.viewerId) return true;
  if (!opts.parentId) return false;
  const space = spaceSql(opts.dataRoomId);
  const result = await (opts.client ?? db).execute(sql`
    WITH RECURSIVE up AS (
      SELECT id, "parentId", "uploadedByViewerId", 0 AS depth
      FROM node
      WHERE id = ${opts.parentId}
        AND "organizationId" = ${opts.organizationId}
        AND ${space.anchor}
        AND "nodeType" = 'FOLDER'
        AND "status" = 'active'
      UNION ALL
      SELECT n.id, n."parentId", n."uploadedByViewerId", u.depth + 1
      FROM node n
      JOIN up u ON n.id = u."parentId"
      WHERE n."organizationId" = ${opts.organizationId}
        AND ${space.step}
        AND n."nodeType" = 'FOLDER'
        AND n."status" = 'active'
        AND u.depth < ${MAX_DEPTH}
    )
    SELECT EXISTS(
      SELECT 1 FROM up WHERE "uploadedByViewerId" = ${opts.viewerId}
    ) AS ok
  `);
  return existsOk(result);
}
