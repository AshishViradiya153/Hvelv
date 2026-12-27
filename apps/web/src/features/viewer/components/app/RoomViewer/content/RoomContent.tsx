"use client";

import * as React from "react";
import { useSyncExternalStore } from "react";
import { useLingui } from "@lingui/react/macro";

import type { ExportFormat } from "@hvelv/shared/lib/exportFormat";

import type {
  DataroomPreview,
  DataroomPreviewDocument,
  DataroomPreviewFolder,
  DataroomPreviewSection,
} from "@/features/datarooms/server";
import { useViewerRootTabs } from "@/features/viewer/components/app/chrome/nav/rootTabs";
import { useViewerSession } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";
import type { ViewerCrumb } from "@/features/viewer/components/app/chrome/shell/header/buildUploadBreadcrumbs";
import { AskQuestionDialog } from "@/features/viewer/components/app/dialogs/AskQuestionDialog";
import { ViewQADialog } from "@/features/viewer/components/app/dialogs/ViewQADialog";
import {
  VIEWER_DATAROOM_LAYOUT,
  type ViewerDataroomContentLayout,
} from "@/features/viewer/shared/branding/viewerBrandKit.ts";
import { resolveViewerQAState } from "@/features/viewer/shared/qa/viewerQAState";

import { useViewerBrandKit } from "../../branding";
import { useRoomContentSearch } from "../hooks/useRoomContentSearch";
import type { FolderStats } from "../hooks/useRoomFolderStats";
import { RoomHeader } from "../RoomHeader";
import { SearchToolbar } from "../SearchToolbar";
import { RoomContentBody } from "./RoomContentBody";
import { RoomContentTree } from "./RoomContentTree";
import { useRoomContent } from "./useRoomContent";

export interface RoomContentProps {
  breadcrumbs: ViewerCrumb[];
  navigateToFolder: (folderId: string | null) => void;
  previewData: DataroomPreview;
  isAwaitingPreview?: boolean | undefined;
  folderStats: FolderStats;
  currentItems: {
    folders: DataroomPreviewFolder[];
    documents: DataroomPreviewDocument[];
    sections: DataroomPreviewSection[];
    parentId: string | null;
  };
  /** Downloads bundle: availability, the action, and the export notify prompt. */
  downloads: {
    hasDownloadableItems: boolean;
    onBulkDownload: () => void;
    exportNotifyEmail: () => Promise<{ email: string; emailOptIn: boolean }>;
    onIndexDownload: (format: ExportFormat) => void;
    enableIndexFile: boolean;
  };
  defaultContentLayout?: ViewerDataroomContentLayout | undefined;
}

export function RoomContent({
  breadcrumbs,
  navigateToFolder,
  previewData,
  isAwaitingPreview = false,
  folderStats,
  currentItems,
  downloads,
  defaultContentLayout = VIEWER_DATAROOM_LAYOUT,
}: RoomContentProps) {
  // Viewer identity (linkId, viewId, tokens, preview flags, domain) lives in
  // the session context — this pane renders inside <ViewerSessionProvider>.
  const session = useViewerSession();
  const {
    linkId,
    viewId,
    viewAssetToken,
    isPreview,
    previewToken,
    domain,
    domainKey,
  } = session;
  const {
    hasDownloadableItems,
    onBulkDownload: handleBulkDownload,
    exportNotifyEmail,
    onIndexDownload: handleIndexDownload,
    enableIndexFile,
  } = downloads;
  const brandKit = useViewerBrandKit();
  const showLastUpdatedDate = brandKit?.showLastUpdatedDate ?? true;

  const showFolderTree = brandKit?.showFolderTree ?? true;
  const hasTreeContent =
    previewData.folderTree.root.length > 0 ||
    Object.keys(previewData.folderTree.children).length > 0;
  const treeEnabled = showFolderTree && hasTreeContent;

  const treeStorageKey = `viewer:tree:${linkId}`;
  const storedTreeOpen = useSyncExternalStore(
    () => () => {},
    () => {
      try {
        const stored = window.sessionStorage.getItem(treeStorageKey);
        if (stored != null) return stored === "1";
      } catch {
        // Private mode etc. - fall through to viewport default.
      }
      return window.matchMedia("(min-width: 1024px)").matches;
    },
    () => true,
  );
  const [treeOpenOverride, setTreeOpenOverride] = React.useState<
    boolean | null
  >(null);
  const treeOpen = treeOpenOverride ?? storedTreeOpen;
  const setTreeOpenPersisted = React.useCallback(
    (open: boolean) => {
      setTreeOpenOverride(open);
      try {
        window.sessionStorage.setItem(treeStorageKey, open ? "1" : "0");
      } catch {
        // Storage may be unavailable; tree state stays in memory.
      }
    },
    [treeStorageKey],
  );
  const { downloadsActive } = useViewerRootTabs();

  const {
    isAskOpen,
    isViewQAOpen,
    onCloseAskQuestionDialog,
    onCloseViewQADialog,
    isDownloading,
    handleDownload,
    handleFolderDownload,
    hasPublishedQA,
    isCheckingQA,
    enableQA,
    handleQAShortcut,
  } = useRoomContent({
    previewData,
    linkId,
    viewId,
    isPreview,
    previewToken,
    viewAssetToken,
    isAwaitingPreview,
    exportNotifyEmail,
  });
  const qa = {
    state: resolveViewerQAState({
      isCheckingQA: Boolean(isCheckingQA),
      hasPublishedQA,
      enableQA,
      isPreview,
    }),
    onShortcut: handleQAShortcut,
  };

  const { t } = useLingui();
  const { query, setQuery, clearQuery, visibleItems, isSearching } =
    useRoomContentSearch(previewData, currentItems);

  const searchEmptyState = isSearching
    ? {
        title: t`No matches`,
        description: t`No folders or documents match your search.`,
      }
    : undefined;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RoomHeader
        breadcrumbs={breadcrumbs}
        navigateToFolder={navigateToFolder}
        bulkDownload={{
          available: hasDownloadableItems,
          onRun: handleBulkDownload,
        }}
        qa={qa}
        tree={
          treeEnabled
            ? {
                enabled: treeEnabled,
                open: treeOpen,
                onOpenTree: () => setTreeOpenPersisted(true),
              }
            : undefined
        }
      />
      <RoomContentBody
        toolbar={
          downloadsActive ? null : (
            <SearchToolbar
              query={query}
              onQueryChange={setQuery}
              onClear={clearQuery}
              hasDownloadableItems={hasDownloadableItems}
              onBulkDownload={handleBulkDownload}
              enableIndexFile={enableIndexFile}
              isPreview={isPreview}
              onIndexDownload={handleIndexDownload}
            />
          )
        }
        isAwaitingPreview={isAwaitingPreview}
        previewData={previewData}
        currentItems={visibleItems}
        emptyState={searchEmptyState}
        navigateToFolder={navigateToFolder}
        folderStats={folderStats}
        handleDownload={handleDownload}
        handleFolderDownload={handleFolderDownload}
        isDownloading={isDownloading}
        linkId={linkId}
        viewId={viewId}
        isPreview={isPreview}
        previewToken={previewToken ?? undefined}
        domain={domain ?? undefined}
        domainKey={domainKey ?? undefined}
        contentLayout={defaultContentLayout}
        showLastUpdatedDate={showLastUpdatedDate}
        tree={
          treeEnabled && treeOpen ? (
            <RoomContentTree
              previewData={previewData}
              currentFolderId={currentItems.parentId}
              onNavigate={navigateToFolder}
              onClose={() => setTreeOpenPersisted(false)}
            />
          ) : null
        }
        onCloseTree={() => setTreeOpenPersisted(false)}
      />
      <AskQuestionDialog
        isOpen={isAskOpen}
        onClose={onCloseAskQuestionDialog}
        dataRoomId={previewData.dataroom.id}
        nodeId={currentItems.parentId ?? undefined}
      />
      <ViewQADialog
        isOpen={isViewQAOpen}
        onClose={onCloseViewQADialog}
        dataRoomId={previewData.dataroom.id}
        enableQA={enableQA}
        nodeId={currentItems.parentId ?? undefined}
      />
    </div>
  );
}
