import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  bytesToMB,
  normalizeIndexRow,
  type IndexRow,
} from "./indexFileColumns";

export type IndexSourceFolder = {
  id: string;
  name: string;
  path: string | null;
  parentId: string | null;
  createdAt: Date | null;
  updatedAt: Date | null;
};

type IndexSourceVersion = {
  versionNumber: number | null;
  pageCount: number | null;
  /** False while processing is pending: pageCount still holds its default 1. */
  hasPages?: boolean | null;
  fileSize: number | null;
  contentType: string | null;
  type: string | null;
  updatedAt: Date | null;
};

export type IndexSourceDocument = {
  id: string;
  parentId: string | null;
  createdAt: Date | null;
  updatedAt: Date | null;
  document: {
    id: string;
    name: string | null;
    updatedAt: Date | null;
    version: IndexSourceVersion | null;
  } | null;
};

/** Rebuild paths from the visible tree only: pre-filter paths carry hidden
 * ancestors' names, which must never render into an index. */
export function rebaseVisibleFolderPaths<
  F extends { id: string; name: string; parentId: string | null },
>(folders: readonly F[]): Array<F & { path: string }> {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const cache = new Map<string, string>();
  const visiting = new Set<string>();
  const pathOf = (id: string): string => {
    const cached = cache.get(id);
    if (cached !== undefined) return cached;
    const folder = byId.get(id);
    if (!folder || visiting.has(id)) return "";
    visiting.add(id);
    const parent = folder.parentId ? pathOf(folder.parentId) : "";
    visiting.delete(id);
    const path = `${parent}/${folder.name}`;
    cache.set(id, path);
    return path;
  };
  return folders.map((folder) => ({ ...folder, path: pathOf(folder.id) }));
}

/** Shared row assembly for the viewer and org index-file endpoints. */
export function buildIndexRows(input: {
  translate: MsgTr;
  dataroom: { name: string; createdAt: Date | null; updatedAt: Date | null };
  folders: IndexSourceFolder[];
  sections?: IndexSourceFolder[];
  documents: IndexSourceDocument[];
  urls: {
    dataroom: string;
    folder: (id: string) => string;
    document: (id: string) => string;
    absolute: (url: string) => string;
  };
}): { rows: IndexRow[]; fileCount: number; folderCount: number } {
  const {
    translate,
    dataroom,
    folders,
    sections = [],
    documents,
    urls,
  } = input;
  const allFolders = [...folders, ...sections];
  const folderById = new Map(allFolders.map((folder) => [folder.id, folder]));

  const rootRow: IndexRow = {
    name: dataroom.name,
    type: translate(msg`Root Folder`),
    path: "/",
    version: "",
    pages: "",
    size: "",
    onlineLink: urls.absolute(urls.dataroom),
    mimeType: "",
    addedAt: dataroom.createdAt?.toISOString(),
    lastUpdatedAt: dataroom.updatedAt?.toISOString(),
  };

  const folderRows: IndexRow[] = allFolders
    .toSorted((a, b) => {
      const aPath = a.path ?? "/";
      const bPath = b.path ?? "/";
      if (aPath !== bPath) return aPath.localeCompare(bPath);
      return a.name.localeCompare(b.name);
    })
    .map((folder) => {
      const folderPath =
        !folder.path || folder.path === "/"
          ? "/"
          : `${folder.path.replace(/\/$/, "")}/`;
      return {
        name: folder.name,
        type: translate(msg`Folder`),
        path: folderPath,
        version: "",
        pages: "",
        size: "",
        onlineLink: urls.absolute(urls.folder(folder.id)),
        mimeType: "",
        addedAt: folder.createdAt?.toISOString(),
        lastUpdatedAt: folder.updatedAt?.toISOString(),
      };
    });

  const fileRows: IndexRow[] = documents
    .toSorted((a, b) => {
      const aFolderPath =
        (a.parentId ? folderById.get(a.parentId)?.path : "/") ?? "/";
      const bFolderPath =
        (b.parentId ? folderById.get(b.parentId)?.path : "/") ?? "/";
      if (aFolderPath !== bFolderPath)
        return aFolderPath.localeCompare(bFolderPath);

      return (a.document?.name ?? "").localeCompare(b.document?.name ?? "");
    })
    .map((doc) => {
      const folder = doc.parentId ? folderById.get(doc.parentId) : undefined;
      const filePath =
        !folder?.path || folder.path === "/"
          ? "/"
          : `${folder.path.replace(/\/$/, "")}/`;

      const version = doc.document?.version ?? null;
      const lastUpdated =
        version?.updatedAt || doc.updatedAt || doc.document?.updatedAt;

      return {
        name: doc.document?.name ?? "",
        type: translate(msg`File`),
        path: filePath,
        version: version?.versionNumber ?? "",
        // Unknown stays blank: pageCount defaults to 1 before processing,
        // and 0 pages / 0 MB would read as real values.
        pages: version?.hasPages ? (version.pageCount ?? "") : "",
        size: version?.fileSize == null ? "" : bytesToMB(version.fileSize),
        onlineLink: urls.absolute(urls.document(doc.document?.id ?? "")),
        mimeType: version?.contentType || version?.type || "unknown",
        addedAt: doc.createdAt?.toISOString(),
        lastUpdatedAt: lastUpdated?.toISOString(),
      };
    });

  const rows = [rootRow, ...folderRows, ...fileRows].map((row) =>
    normalizeIndexRow(row),
  );

  return {
    rows,
    fileCount: fileRows.length,
    folderCount: folderRows.length,
  };
}
