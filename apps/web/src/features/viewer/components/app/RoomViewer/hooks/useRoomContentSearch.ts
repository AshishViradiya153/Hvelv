"use client";

import * as React from "react";

import type { DataroomPreview } from "@/features/datarooms/server";
import {
  buildFolderPathLabels,
  resolveRoomContentItems,
  type RoomContentItems,
} from "@/features/viewer/shared/roomSearchUtils.ts";

export function useRoomContentSearch(
  previewData: DataroomPreview,
  currentItems: RoomContentItems,
) {
  const [query, setQuery] = React.useState("");
  const deferredQuery = React.useDeferredValue(query);
  const parentIdRef = React.useRef(currentItems.parentId);

  // Leaving the folder (breadcrumb / tree / card) resets search so the
  // destination folder shows its real children, not stale hits.
  React.useEffect(() => {
    if (parentIdRef.current === currentItems.parentId) return;
    parentIdRef.current = currentItems.parentId;
    setQuery("");
  }, [currentItems.parentId]);

  const pathLabels = React.useMemo(
    () => buildFolderPathLabels(previewData),
    [previewData],
  );

  const { items: visibleItems, isSearching } = React.useMemo(
    () =>
      resolveRoomContentItems(
        previewData,
        currentItems,
        deferredQuery,
        pathLabels,
      ),
    [previewData, currentItems, deferredQuery, pathLabels],
  );

  const clearQuery = React.useCallback(() => setQuery(""), []);

  return {
    query,
    setQuery,
    clearQuery,
    visibleItems,
    isSearching,
  };
}
