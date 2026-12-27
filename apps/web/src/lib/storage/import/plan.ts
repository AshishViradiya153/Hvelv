import { getMimeFromExtension } from "@/lib/constants/fileTypes";
import { pushCapped } from "@/lib/utils/pushCapped";

import {
  IMPORT_MAX_OBJECT_BYTES,
  IMPORT_MAX_OBJECTS,
  IMPORT_MAX_PATH_DEPTH,
  IMPORT_MAX_PATH_LENGTH,
  IMPORT_MAX_TOTAL_BYTES,
  IMPORT_SUMMARY_ITEM_CAP,
} from "./limits";
import { depthOfPath, extensionOf } from "./paths";
import {
  compactSelection,
  folderPathForImportKey,
  isKeyUnderAnyPrefix,
  matchingPrefix,
  uniqueImportRootLabels,
} from "./prefixes";
import {
  seedImportStats,
  type ImportJobStats,
  type ImportSelectionEntry,
} from "./types";

export type PlannedCopy = {
  key: string;
  name: string;
  size: number;
  etag: string | null;
  contentType: string | null;
  folderPath: string | null;
  isUpdate: boolean;
  documentId: string | null;
  copyVersion: boolean;
};

export type PlannedInput = {
  key: string;
  name: string;
  size: number;
  etag: string | null;
  contentType: string | null;
};

/** `items` are the planned copies; unchanged items only need a placement. */
export type CopyPlan = {
  items: PlannedCopy[];
  stats: ImportJobStats;
};

/** Pure (no I/O); an etag match skips the copy but still needs a destination placement. */
export function planImport({
  files,
  scanPrefixes,
  hidePrefix,
  existingByKey,
  selectionItems = [],
  maxObjects = IMPORT_MAX_OBJECTS,
  maxObjectBytes = IMPORT_MAX_OBJECT_BYTES,
  maxTotalBytes = IMPORT_MAX_TOTAL_BYTES,
  maxPathDepth = IMPORT_MAX_PATH_DEPTH,
  maxPathLength = IMPORT_MAX_PATH_LENGTH,
}: {
  files: PlannedInput[];
  scanPrefixes: string[];
  hidePrefix: string | null;
  existingByKey: Map<string, { etag: string | null; documentId: string }>;
  selectionItems?: ImportSelectionEntry[] | undefined;
  maxObjects?: number | undefined;
  maxObjectBytes?: number | undefined;
  maxTotalBytes?: number | undefined;
  maxPathDepth?: number | undefined;
  maxPathLength?: number | undefined;
}): CopyPlan {
  const stats = seedImportStats();
  const items: PlannedCopy[] = [];

  const skip = (key: string, reason: string) => {
    stats.skipped += 1;
    stats.skippedItems = pushCapped(
      stats.skippedItems,
      { key, reason },
      IMPORT_SUMMARY_ITEM_CAP,
    );
  };

  let bytesReserved = 0;

  const compactItems = compactSelection(selectionItems);
  const rootLabels = uniqueImportRootLabels(
    compactItems
      .filter((item) => item.type === "prefix")
      .map((item) => item.key),
  );

  for (const file of files) {
    const existing = existingByKey.get(file.key);
    const unchanged = Boolean(
      existing &&
      ((existing.etag && existing.etag === file.etag) ||
        (!existing.etag && !file.etag)),
    );
    const isUpdate = Boolean(existing);

    if (!isKeyUnderAnyPrefix(file.key, scanPrefixes)) {
      skip(file.key, "Outside the prefixes you allowed us to scan");
      continue;
    }
    if (hidePrefix && file.key.startsWith(hidePrefix)) {
      skip(file.key, "Hvelv-owned object");
      continue;
    }

    const folderPath = folderPathForImportKey(
      file.key,
      compactItems,
      rootLabels,
    );
    if (folderPath && folderPath.length > maxPathLength) {
      skip(file.key, "Folder path is too long");
      continue;
    }
    if (depthOfPath(folderPath) > maxPathDepth) {
      skip(file.key, "Folder tree is too deep");
      continue;
    }

    if (!Number.isFinite(file.size) || file.size < 0) {
      skip(file.key, "Invalid object size");
      continue;
    }

    if (!getMimeFromExtension(extensionOf(file.name))) {
      skip(file.key, "File type is not supported");
      continue;
    }

    if (file.size > maxObjectBytes) {
      skip(file.key, "File is larger than the import limit");
      continue;
    }
    if (!unchanged && bytesReserved + file.size > maxTotalBytes) {
      skip(file.key, "This import would exceed the total size limit");
      continue;
    }

    if (unchanged) {
      stats.skipped += 1;
      stats.skippedItems = pushCapped(
        stats.skippedItems,
        { key: file.key, reason: "Already imported" },
        IMPORT_SUMMARY_ITEM_CAP,
      );
    } else {
      bytesReserved += file.size;
    }
    items.push({
      key: file.key,
      name: file.name,
      size: file.size,
      etag: file.etag,
      contentType: file.contentType,
      folderPath,
      isUpdate,
      documentId: isUpdate ? (existing?.documentId ?? null) : null,
      copyVersion: !unchanged,
    });
  }

  if (items.length > maxObjects) {
    throw new Error(
      `This selection has more than ${maxObjects} supported files. Narrow the folders and try again.`,
    );
  }

  stats.listed = files.length;
  stats.bytesCopied = bytesReserved;

  return { items, stats };
}

/** Documents per selected many-room prefix, including placement-only ones. */
export function countDocumentsByPrefix(
  items: readonly Pick<PlannedCopy, "key">[],
  prefixes: readonly string[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const planned of items) {
    const match = matchingPrefix(planned.key, prefixes);
    if (match) counts.set(match, (counts.get(match) ?? 0) + 1);
  }
  return counts;
}

/** Plan folder paths plus `additionalPaths` (e.g. many-room roots). */
export function planFolderPaths(
  plan: CopyPlan,
  additionalPaths: string[] = [],
): string[] {
  return Array.from(
    new Set([
      ...additionalPaths,
      ...plan.items
        .map((item) => item.folderPath)
        .filter((path): path is string => Boolean(path)),
    ]),
  );
}
