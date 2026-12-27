import { boundedPage, MAX_PER_PAGE } from "@hvelv/shared/api/pagination";

import { parseParentInput } from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination.ts";

export const VIEWER_UPLOADS_PER_PAGE = 10;
export const VIEWER_UPLOADS_MAX_PER_PAGE = MAX_PER_PAGE;

/** Viewer root → destination folder (or true root). */
export function effectiveViewerParentId(
  targetParentId: string | null,
  destinationFolderId: string | null,
): string | null {
  return targetParentId ?? destinationFolderId ?? null;
}

/** Destination children map to null so they match viewer "root". */
export function clientFacingParentId(
  rawParentId: string | null | undefined,
  destinationFolderId: string | null,
): string | null {
  const parentId = rawParentId ?? null;
  if (!parentId) return null;
  if (destinationFolderId && parentId === destinationFolderId) return null;
  return parentId;
}

export function nestedFolderOk(opts: {
  targetParentId: string | null;
  destinationFolderId: string | null;
  viewerFolderUploadEnabled: boolean;
}): boolean {
  const target = opts.targetParentId;
  if (!target) return true;
  if (opts.destinationFolderId && target === opts.destinationFolderId) {
    return true;
  }
  return opts.viewerFolderUploadEnabled;
}

export function uploadParentId(
  currentFolderId: string | null | undefined,
  folders?: ReadonlyArray<{ id: string }>,
): string | null {
  if (!currentFolderId || currentFolderId === "root") return null;
  const id = parseParentInput(currentFolderId);
  if (!id) return null;
  if (folders && !folders.some((folder) => folder.id === id)) return null;
  return id;
}

export type ViewerUploadsSort = "recent" | "name";

type FolderRow = {
  id: string;
  name: string;
  parentId: string | null;
  updatedAt: string | null;
};

export function filterFolders<T extends FolderRow>(opts: {
  folders: T[];
  parentId?: string | null | undefined;
  q?: string | null | undefined;
  sort: ViewerUploadsSort;
  dir: "asc" | "desc";
}): T[] {
  const parentKey =
    opts.parentId === undefined
      ? undefined
      : opts.parentId === "root" || opts.parentId === null
        ? null
        : opts.parentId;
  const q = (opts.q ?? "").trim().toLowerCase();
  const rows = opts.folders.filter((folder) => {
    if (parentKey !== undefined && (folder.parentId ?? null) !== parentKey) {
      return false;
    }
    if (q && !folder.name.toLowerCase().includes(q)) return false;
    return true;
  });
  const dirMul = opts.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (opts.sort === "name") {
      return a.name.localeCompare(b.name) * (opts.dir === "desc" ? -1 : 1);
    }
    const at = a.updatedAt ? Date.parse(a.updatedAt) : 0;
    const bt = b.updatedAt ? Date.parse(b.updatedAt) : 0;
    const aTime = Number.isFinite(at) ? at : 0;
    const bTime = Number.isFinite(bt) ? bt : 0;
    if (aTime !== bTime) return (aTime - bTime) * dirMul;
    return a.name.localeCompare(b.name);
  });
}

type PagePlan = {
  total: number;
  pageCount: number;
  folderOffset: number;
  folderLimit: number;
  fileOffset: number;
  fileLimit: number;
};

/** Folders first, then files, one combined page. */
export function planPage(opts: {
  folderCount: number;
  fileTotal: number;
  page: number;
  perPage: number;
}): PagePlan {
  const folderCount = Math.max(0, opts.folderCount);
  const fileTotal = Math.max(0, opts.fileTotal);
  const window = boundedPage(opts.page, Math.max(1, opts.perPage));
  const perPage = window.perPage;
  const total = folderCount + fileTotal;
  const pageCount = Math.max(1, Math.ceil(total / perPage) || 1);
  const offset = window.offset;
  if (total === 0 || offset >= total) {
    return {
      total,
      pageCount,
      folderOffset: 0,
      folderLimit: 0,
      fileOffset: 0,
      fileLimit: 0,
    };
  }
  if (offset < folderCount) {
    const folderLimit = Math.min(perPage, folderCount - offset);
    return {
      total,
      pageCount,
      folderOffset: offset,
      folderLimit,
      fileOffset: 0,
      fileLimit: perPage - folderLimit,
    };
  }
  return {
    total,
    pageCount,
    folderOffset: 0,
    folderLimit: 0,
    fileOffset: offset - folderCount,
    fileLimit: perPage,
  };
}
