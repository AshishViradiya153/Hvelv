import "server-only";

import { db, eq, inArray, isNull } from "@hvelv/db";
import { document, node } from "@hvelv/db/schema";

import {
  activeFolderAncestors,
  type FolderWalkScope,
} from "@/features/content/server";
import { FOLDER_NAME_MAX } from "@/features/sharing/shared/file-requests/destination/folders/fileName.ts";
import { clientFacingParentId } from "@/features/sharing/shared/file-requests/destination/folders/viewerFolderScope.ts";
import { ApiError } from "@/lib/api/errors";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

import { type FolderListSource, type FolderTargetRow } from "./shared";

export type ViewerFolderListRow = {
  id: string;
  name: string;
  parentId: string | null;
  path: string | null;
  folderCount: number;
  fileCount: number;
  updatedAt: string | null;
  ownedByViewer: boolean;
};

export function joinPath(chain: string[]): string | null {
  if (chain.length === 0) return null;
  return chain.join(" / ");
}

function childCounts(parentIds: Array<string | null | undefined>) {
  const map = new Map<string, number>();
  for (const parentId of parentIds) {
    if (!parentId) continue;
    map.set(parentId, (map.get(parentId) ?? 0) + 1);
  }
  return map;
}

export function walkScope(
  organizationId: string,
  dataRoomId: string | null,
): FolderWalkScope {
  return dataRoomId
    ? { spaceType: "DATAROOM", dataRoomId, organizationId }
    : { spaceType: "LIBRARY", organizationId };
}

function relativePath(
  folderId: string,
  byId: Map<string, { name: string; parentId: string | null }>,
  destinationFolderId: string | null,
): string | null {
  const chain: string[] = [];
  let cur: string | null = folderId;
  let guard = 0;
  while (cur && guard++ < 64) {
    if (destinationFolderId && cur === destinationFolderId) break;
    const folder = byId.get(cur);
    if (!folder) break;
    chain.unshift(folder.name);
    cur = folder.parentId ?? null;
    if (destinationFolderId && cur === destinationFolderId) break;
  }
  chain.pop(); // name is on the row; path is ancestors only
  return joinPath(chain);
}

export async function viewerUploadParentIds(opts: {
  organizationId: string;
  linkId: string;
  viewerId: string;
  dataRoomId: string | null;
}): Promise<string[]> {
  const space =
    opts.dataRoomId != null
      ? andAll(
          eq(node.spaceType, "DATAROOM"),
          eq(node.dataRoomId, opts.dataRoomId),
        )
      : eq(node.spaceType, "LIBRARY");
  const rows = await db
    .select({ parentId: node.parentId })
    .from(node)
    .innerJoin(document, eq(document.id, node.documentId))
    .where(
      andAll(
        eq(document.organizationId, opts.organizationId),
        eq(document.sourceLinkId, opts.linkId),
        eq(document.uploadedByViewerId, opts.viewerId),
        eq(document.status, "active"),
        isNull(document.deletedAt),
        eq(node.organizationId, opts.organizationId),
        eq(node.nodeType, "DOCUMENT"),
        eq(node.status, "active"),
        space,
      ),
    );
  return rows.flatMap((row) => (row.parentId ? [row.parentId] : []));
}

function countByFolder(parentIds: string[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const parentId of parentIds) {
    map.set(parentId, (map.get(parentId) ?? 0) + 1);
  }
  return map;
}

export async function mergeAncestorNames(
  folders: FolderListSource[],
  scope: FolderWalkScope,
): Promise<Map<string, { name: string; parentId: string | null }>> {
  const byId = new Map(
    folders.map((folder) => [
      folder.id,
      { name: folder.name, parentId: folder.parentId },
    ]),
  );
  const ancestors = await activeFolderAncestors(
    folders.map((folder) => folder.id),
    scope,
  );
  for (const [id, row] of ancestors) {
    if (!byId.has(id)) byId.set(id, row);
  }
  return byId;
}

export async function loadVisibleFolders(opts: {
  organizationId: string;
  viewerId: string;
  dataRoomId: string | null;
  fileParentIds: string[];
}): Promise<FolderListSource[]> {
  const { organizationId, viewerId, dataRoomId } = opts;
  if (dataRoomId) {
    const parentIds = opts.fileParentIds;
    return db.query.node.findMany({
      columns: {
        id: true,
        name: true,
        parentId: true,
        updatedAt: true,
        uploadedByViewerId: true,
      },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, organizationId),
            eq(t.dataRoomId, dataRoomId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
            parentIds.length > 0
              ? orAll(
                  eq(t.uploadedByViewerId, viewerId),
                  inArray(t.id, parentIds),
                )
              : eq(t.uploadedByViewerId, viewerId),
          ),
      },
      orderBy: { name: "asc", id: "asc" },
    });
  }
  return db.query.node.findMany({
    columns: {
      id: true,
      name: true,
      parentId: true,
      updatedAt: true,
      uploadedByViewerId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
          opts.fileParentIds.length > 0
            ? orAll(
                eq(t.uploadedByViewerId, viewerId),
                inArray(t.id, opts.fileParentIds),
              )
            : eq(t.uploadedByViewerId, viewerId),
        ),
    },
    orderBy: { name: "asc", id: "asc" },
  });
}

export function toListRows(
  folders: FolderListSource[],
  fileParents: string[],
  destinationFolderId: string | null,
  viewerId: string,
  byId: Map<string, { name: string; parentId: string | null }>,
): ViewerFolderListRow[] {
  const uniqueParents = [...new Set(fileParents)];
  const inScope = destinationFolderId
    ? new Set(folders.map((folder) => folder.id))
    : null;
  const scoped = destinationFolderId
    ? folders.filter((folder) => folder.id !== destinationFolderId)
    : folders;
  const allowed = new Set<string>();
  for (const parentId of uniqueParents) {
    if (!inScope || inScope.has(parentId)) allowed.add(parentId);
  }
  for (const folder of scoped) {
    if (folder.uploadedByViewerId === viewerId) allowed.add(folder.id);
  }
  const visible = scoped.filter((folder) => allowed.has(folder.id));
  const fileCountByParent = countByFolder(fileParents);
  const folderCountByParent = childCounts(
    visible.map((folder) => folder.parentId),
  );
  return visible.map((folder) => ({
    id: folder.id,
    name: folder.name,
    parentId: clientFacingParentId(folder.parentId, destinationFolderId),
    path: relativePath(folder.id, byId, destinationFolderId),
    folderCount: folderCountByParent.get(folder.id) ?? 0,
    fileCount: fileCountByParent.get(folder.id) ?? 0,
    updatedAt: folder.updatedAt
      ? new Date(folder.updatedAt).toISOString()
      : null,
    ownedByViewer: folder.uploadedByViewerId === viewerId,
  }));
}

/** Dest folders: viewer-created plus parents of this viewer's files. */

export async function loadActiveFolder(
  organizationId: string,
  folderId: string,
): Promise<FolderTargetRow | null> {
  const row = await db.query.node.findFirst({
    columns: {
      id: true,
      name: true,
      parentId: true,
      nodeType: true,
      spaceType: true,
      dataRoomId: true,
      uploadedByViewerId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, folderId),
          eq(t.organizationId, organizationId),
          eq(t.status, "active"),
        ),
    },
  });
  if (!row || row.nodeType !== "FOLDER") return null;
  return {
    id: row.id,
    name: row.name,
    parentId: row.parentId ?? null,
    nodeType: row.nodeType,
    spaceType: row.spaceType,
    dataRoomId: row.dataRoomId ?? null,
    uploadedByViewerId: row.uploadedByViewerId ?? null,
  };
}

/** The one folder-name rule for viewer folders (create + rename). */
export function validFolderName(name: string): string {
  const trimmed = name.trim();
  const invalid = (message: string) =>
    new ApiError({ code: "bad_request", message });
  if (!trimmed) throw invalid("Folder name cannot be empty");
  if (/\p{Cc}/u.test(trimmed)) {
    throw invalid("Folder name cannot contain control characters");
  }
  // Reject overlong names instead of truncating (zod caps at 100).
  if ([...trimmed].length > FOLDER_NAME_MAX) {
    throw invalid("Folder name must be 100 characters or fewer");
  }
  if (trimmed.includes("/") || trimmed.includes("\\")) {
    throw invalid("Folder name cannot contain slashes");
  }
  if (trimmed === "." || trimmed === "..") throw invalid("Invalid folder name");
  return trimmed;
}
