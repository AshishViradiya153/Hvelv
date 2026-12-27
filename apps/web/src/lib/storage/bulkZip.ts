import type { StorageTarget } from "@hvelv/object-storage";

type BulkZipItemType = "pdf" | "image" | "video" | "audio" | "other";

export type BulkZipFile = {
  key: string;
  zipPath: string;
  type: BulkZipItemType;
  originalFileName: string;
  pageCount?: number | null | undefined;
  contentType?: string | null | undefined;
  isDirectory?: boolean | undefined;
  target?: StorageTarget | undefined;
};

type FolderStructure = Record<
  string,
  {
    path: string;
    files: Array<{
      name: string;
      key: string;
      type?: string | undefined;
      numPages?: number | undefined;
      contentType?: string | null | undefined;
    }>;
  }
>;

/** Archive layout, not folder identity: strip both edges so a trailing
 *  slash cannot produce `Folder//file.pdf` entries. */
function zipEntryDir(path: string): string {
  return path.replace(/^\/+|\/+$/g, "");
}

function mapType(raw?: string): BulkZipItemType {
  if (raw === "pdf") return "pdf";
  if (raw === "image") return "image";
  if (raw === "video") return "video";
  if (raw === "audio") return "audio";
  return "other";
}

export function bulkZipFilesFromFolders(
  folderStructure: FolderStructure,
): BulkZipFile[] {
  return Object.values(folderStructure).flatMap((folder): BulkZipFile[] => {
    const folderPath = zipEntryDir(folder.path);
    if (folder.files.length === 0) {
      // Empty folders vanish from ZIPs unless given an explicit entry;
      // the archive root itself needs none.
      if (!folderPath) return [];
      return [
        {
          key: "",
          zipPath: `${folderPath}/`,
          type: "other" as const,
          originalFileName: folderPath.split("/").pop() ?? "folder",
          isDirectory: true,
        },
      ];
    }
    return folder.files.map((f) => ({
      key: f.key,
      zipPath: `${folderPath}${folderPath ? "/" : ""}${f.name}`,
      type: mapType(f.type),
      originalFileName: f.name,
      pageCount: typeof f.numPages === "number" ? f.numPages : null,
      contentType: f.contentType ?? null,
    }));
  });
}

type ZipFileEntry = {
  name: string;
  key: string;
  type?: string | undefined;
  numPages?: number | undefined;
  contentType?: string | null | undefined;
};

type ZipFolderEntry = {
  name: string;
  path: string;
  files: ZipFileEntry[];
};

export type ZipFolderBuilder = {
  folderStructure: Record<string, ZipFolderEntry>;
  fileKeys: string[];
  addFile: (opts: {
    path: string;
    fileName: string;
    fileKey: string;
    fileType?: string | undefined;
    numPages?: number | undefined;
    contentType?: string | null | undefined;
  }) => void;
  ensureFolder: (path: string, fallbackName: string) => ZipFolderEntry;
};

/** Root-relative archive path: the single rewrite shared by the builder and
 *  every manifest writer (they MUST agree or Recreate rebuilds the wrong layout). */
export function relativeArchivePath(
  root: { path: string; name: string },
  absolutePath: string,
): string {
  // Normalize trailing slashes on both sides: "/a/b/" and "/a/b" are the
  // same folder, and a mismatch would leak the absolute path into the ZIP.
  const rootPath = root.path.replace(/\/+$/, "") || "/";
  const path = absolutePath.replace(/\/+$/, "") || "/";
  if (path === rootPath) return root.name;
  const prefix = rootPath === "/" ? "/" : `${rootPath}/`;
  if (path.startsWith(prefix)) {
    return root.name + path.slice(prefix.length - 1);
  }
  return absolutePath;
}

export function createZipFolderBuilder(options?: {
  folderNames?: Map<string, string> | undefined;
  rootFolder?: { path: string; name: string } | undefined;
}): ZipFolderBuilder {
  const { folderNames, rootFolder } = options ?? {};
  const folderStructure: Record<string, ZipFolderEntry> = {};
  const fileKeys: string[] = [];

  const toRelative = (path: string): string =>
    rootFolder ? relativeArchivePath(rootFolder, path) : path;

  const ensureFolder = (path: string, fallbackName: string): ZipFolderEntry => {
    const effectivePath = toRelative(path);
    let entry = folderStructure[effectivePath];
    if (!entry) {
      entry = {
        name: folderNames?.get(effectivePath) ?? fallbackName,
        path: effectivePath,
        files: [],
      };
      folderStructure[effectivePath] = entry;
    }
    return entry;
  };

  const addFile = (opts: {
    path: string;
    fileName: string;
    fileKey: string;
    fileType?: string | undefined;
    numPages?: number | undefined;
    contentType?: string | null | undefined;
  }): void => {
    const { path, fileName, fileKey, fileType, numPages, contentType } = opts;
    const effectivePath = toRelative(path);
    const pathParts = effectivePath.split("/").filter(Boolean);
    let currentPath = "";

    for (const part of pathParts) {
      // No leading slash: the leaf path is "A/B", so the intermediates must
      // be "A" and "A/B" too (a "/A" key never matches folderNames).
      currentPath = currentPath ? `${currentPath}/${part}` : part;
      ensureFolder(currentPath, part);
    }

    const leaf = ensureFolder(
      effectivePath,
      pathParts[pathParts.length - 1] ?? "Root",
    );
    leaf.files.push({
      name: fileName,
      key: fileKey,
      type: fileType,
      numPages,
      contentType,
    });
    fileKeys.push(fileKey);
  };

  return { folderStructure, fileKeys, addFile, ensureFolder };
}
