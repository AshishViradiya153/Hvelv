"use client";

import * as React from "react";

import type { DataroomPreview } from "@/features/datarooms/server";
import { useRoomBreadcrumbs } from "@/features/viewer/components/app/chrome/shell/header/ViewerCrumbRow";
import { useLocalStorageQuery } from "@/hooks/query/useLocalStorage";

import { useRoomFolderStats } from "../hooks/useRoomFolderStats";

interface RoomViewerStateArgs {
  linkId: string;
  dataRoomId: string;
  isFetchingPreview: boolean;
  initialPreviewData?: DataroomPreview | null | undefined;
  folderIdFromUrl?: string | null | undefined;
  pathname: string;
}

export function useRoomViewerState({
  linkId,
  dataRoomId: _dataRoomId,
  isFetchingPreview: _isFetchingPreview,
  initialPreviewData,
  folderIdFromUrl = null,
  pathname,
}: RoomViewerStateArgs) {
  const preview = initialPreviewData ?? null;

  const [selectedFolderId, setSelectedFolderId] = useLocalStorageQuery<
    string | null
  >(`dataroom_${linkId}_selectedFolderId`, null);

  const folderConsumedRef = React.useRef<boolean>(false);
  const prevFolderParamRef = React.useRef<string | null>(folderIdFromUrl);

  React.useEffect(() => {
    if (!preview || !selectedFolderId) return;
    const exists = preview.folders.some((f) => f.id === selectedFolderId);
    if (!exists) setSelectedFolderId(null);
  }, [preview, selectedFolderId, setSelectedFolderId]);

  React.useEffect(() => {
    if (prevFolderParamRef.current !== folderIdFromUrl) {
      prevFolderParamRef.current = folderIdFromUrl;
      folderConsumedRef.current = false;
    }
    if (!preview || !folderIdFromUrl) return;
    if (folderConsumedRef.current) return;
    const exists = preview.folders.some((f) => f.id === folderIdFromUrl);
    if (!exists) return;
    if (selectedFolderId !== folderIdFromUrl) {
      setSelectedFolderId(folderIdFromUrl);
      return;
    }
    folderConsumedRef.current = true;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.has("folder")) {
        params.delete("folder");
        const qs = params.toString();
        window.history.replaceState(
          null,
          "",
          qs ? `${pathname}?${qs}` : pathname,
        );
      }
    }
  }, [
    preview,
    folderIdFromUrl,
    selectedFolderId,
    pathname,
    setSelectedFolderId,
  ]);

  const breadcrumbs = useRoomBreadcrumbs(preview, selectedFolderId);

  const currentItems = React.useMemo(() => {
    if (!preview) {
      return { folders: [], documents: [], sections: [], parentId: null };
    }

    const folders = selectedFolderId
      ? preview.folderTree.children[selectedFolderId] || []
      : preview.folderTree.root;

    const documents =
      preview.documentsByFolder[selectedFolderId || "root"] || [];

    const parentId = selectedFolderId;
    const sections = preview.sections.filter((section) =>
      parentId == null
        ? section.parentId == null
        : section.parentId === parentId,
    );

    return { folders, documents, sections, parentId };
  }, [preview, selectedFolderId]);

  const navigateToFolder = React.useCallback(
    (folderId: string | null) => {
      folderConsumedRef.current = true;
      setSelectedFolderId(folderId);
      // Single page scroller: reset to top like a file browser.
      if (typeof window !== "undefined") window.scrollTo(0, 0);
    },
    [setSelectedFolderId],
  );

  const folderStats = useRoomFolderStats(preview);

  return {
    preview,
    selectedFolderId,
    navigateToFolder,
    breadcrumbs,
    folderStats,
    currentItems,
  };
}
