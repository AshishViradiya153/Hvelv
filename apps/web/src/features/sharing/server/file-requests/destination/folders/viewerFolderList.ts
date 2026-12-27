import "server-only";

import {
  activeFolderAncestors,
  descendantActiveFolders,
} from "@/features/content/server";
import { clientFacingParentId } from "@/features/sharing/shared/file-requests/destination/folders/viewerFolderScope.ts";

import {
  joinPath,
  loadVisibleFolders,
  mergeAncestorNames,
  toListRows,
  viewerUploadParentIds,
  walkScope,
  type ViewerFolderListRow,
} from "./viewerFolderShared";

/** Dest folders: viewer-created plus parents of this viewer's files. */
export async function listViewerFolders(opts: {
  organizationId: string;
  linkId: string;
  viewerId: string;
  destinationFolderId: string | null;
  dataRoomId: string | null;
}): Promise<ViewerFolderListRow[]> {
  const { organizationId, linkId, viewerId, destinationFolderId, dataRoomId } =
    opts;
  const scope = walkScope(organizationId, dataRoomId);
  const parentScope = { organizationId, linkId, viewerId, dataRoomId };

  if (destinationFolderId) {
    const [fileParents, folders] = await Promise.all([
      viewerUploadParentIds(parentScope),
      descendantActiveFolders(destinationFolderId, scope).then((rows) =>
        rows.toSorted((a, b) => a.name.localeCompare(b.name)),
      ),
    ]);
    const byId = new Map(
      folders.map((folder) => [
        folder.id,
        { name: folder.name, parentId: folder.parentId },
      ]),
    );
    return toListRows(
      folders,
      fileParents,
      destinationFolderId,
      viewerId,
      byId,
    );
  }

  const fileParents = await viewerUploadParentIds(parentScope);
  const folders = await loadVisibleFolders({
    organizationId,
    viewerId,
    dataRoomId,
    fileParentIds: [...new Set(fileParents)],
  });
  const byId = await mergeAncestorNames(folders, scope);
  return toListRows(folders, fileParents, destinationFolderId, viewerId, byId);
}

export async function createdFolderListRow(opts: {
  id: string;
  name: string;
  parentId: string | null;
  organizationId: string;
  destinationFolderId: string | null;
  dataRoomId: string | null;
}): Promise<ViewerFolderListRow> {
  const pathStart = opts.parentId;
  const byId =
    pathStart && pathStart !== opts.destinationFolderId
      ? await activeFolderAncestors(
          [pathStart],
          walkScope(opts.organizationId, opts.dataRoomId),
        )
      : new Map<string, { name: string; parentId: string | null }>();
  const names: string[] = [];
  let cur: string | null = pathStart;
  let guard = 0;
  while (cur && guard++ < 64) {
    if (opts.destinationFolderId && cur === opts.destinationFolderId) break;
    const folder = byId.get(cur);
    if (!folder) break;
    names.unshift(folder.name);
    cur = folder.parentId;
  }
  return {
    id: opts.id,
    name: opts.name,
    parentId: clientFacingParentId(opts.parentId, opts.destinationFolderId),
    path: joinPath(names),
    folderCount: 0,
    fileCount: 0,
    updatedAt: new Date().toISOString(),
    ownedByViewer: true,
  };
}
