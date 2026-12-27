"use client";

import { useCallback } from "react";

import type { TreeFolder } from "@/features/content/server";
import type { ContentFilter } from "@/lib/constants";
import type { LibraryFolder, RoomFolder } from "@/lib/types/content";

import { buildRowActions, type TrMsg } from "../options/folderActions";
import type { FolderTarget } from "./useFolderDialogs";

interface UseFolderActionOptions {
  activeFilter: ContentFilter;
  isDataroom: boolean;
  space: "library" | "personal";
  canPermanentDeleteInTrash: boolean;
  hasTrashRecovery: boolean;
  hasDatarooms: boolean;
  translate: TrMsg;
  onCreateLink?: ((folder: FolderTarget) => void) | undefined;
  readOnly: boolean;
  docCapDataReady: boolean;
}

/** Row/tree dropdown options for a folder, before placement-specific handlers. */
export function useFolderActionOptions({
  activeFilter,
  isDataroom,
  space,
  canPermanentDeleteInTrash,
  hasTrashRecovery,
  hasDatarooms,
  translate,
  onCreateLink,
  readOnly,
  docCapDataReady,
}: UseFolderActionOptions) {
  // Tree and table rows share one action set; create-link hides unless the
  // host wired the share sheet callback.
  const buildFolderOptions = useCallback(
    (folder: FolderTarget) => {
      const opts = buildRowActions({
        folder,
        activeFilter,
        isDataroom,
        space,
        canPermanentDeleteInTrash,
        hasTrashRecovery,
        hasDatarooms,
        translate,
      });
      const hidden = new Set<string>([
        ...(onCreateLink ? [] : ["create-link"]),
      ]);
      // Archived rooms are read-only: only download survives the menu
      // (every other action would silently no-op or fail at the server).
      const filtered = readOnly
        ? opts.filter((o) => "value" in o && o.value === "download")
        : hidden.size === 0
          ? opts
          : opts.filter((o) => !("value" in o) || !hidden.has(o.value));
      if (docCapDataReady) return filtered;
      return filtered.map((o) =>
        "value" in o && o.value === "upload" ? { ...o, disabled: true } : o,
      );
    },
    [
      activeFilter,
      canPermanentDeleteInTrash,
      docCapDataReady,
      hasDatarooms,
      hasTrashRecovery,
      isDataroom,
      onCreateLink,
      readOnly,
      space,
      translate,
    ],
  );

  const getTreeActionOptions = useCallback(
    (folder: TreeFolder) => buildFolderOptions(folder),
    [buildFolderOptions],
  );

  const getRowActionOptions = useCallback(
    (folder: LibraryFolder | RoomFolder) => buildFolderOptions(folder),
    [buildFolderOptions],
  );

  return { getTreeActionOptions, getRowActionOptions };
}
