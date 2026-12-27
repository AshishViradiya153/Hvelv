"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import { cn } from "@hvelv/ui/lib/utils";

import {
  ScaffoldContainer,
  ScaffoldSection,
  ScaffoldSectionContent,
} from "@/components/layouts";
import type {
  DataroomPreview,
  DataroomPreviewDocument,
  DataroomPreviewFolder,
  DataroomPreviewSection,
} from "@/features/datarooms/server";
import {
  VIEWER_CONTENT,
  VIEWER_GUTTER,
} from "@/features/viewer/components/app/chrome/nav/viewerLayout";
import { FolderGridView } from "@/features/viewer/components/app/viewer/lists/FolderGridView";
import type { ViewerDataroomContentLayout } from "@/features/viewer/shared/branding/viewerBrandKit.ts";

import type { FolderStats } from "../hooks/useRoomFolderStats";

interface RoomViewerContentBodyProps {
  isAwaitingPreview?: boolean | undefined;
  previewData: DataroomPreview;
  currentItems: {
    folders: DataroomPreviewFolder[];
    documents: DataroomPreviewDocument[];
    sections: DataroomPreviewSection[];
    parentId: string | null;
  };
  navigateToFolder: (folderId: string | null) => void;
  folderStats: FolderStats;
  handleDownload: (documentId: string) => void;
  handleFolderDownload: (folderId: string) => void;
  isDownloading: (key?: string) => boolean;
  linkId: string;
  viewId?: string | undefined;
  isPreview?: boolean | undefined;
  previewToken?: string | undefined;
  domain?: string | null | undefined;
  domainKey?: string | null | undefined;
  contentLayout?: ViewerDataroomContentLayout | undefined;
  showLastUpdatedDate?: boolean | undefined;
  tree?: React.ReactNode | undefined;
  onCloseTree?: (() => void) | undefined;
  toolbar?: React.ReactNode | undefined;
  emptyState?: { title: string; description: string } | undefined;
}

export function RoomContentBody({
  isAwaitingPreview,
  previewData,
  currentItems,
  navigateToFolder,
  folderStats,
  handleDownload,
  handleFolderDownload,
  isDownloading,
  linkId,
  viewId,
  isPreview,
  previewToken,
  domain,
  domainKey,
  contentLayout = "GALLERY",
  showLastUpdatedDate = true,
  tree = null,
  onCloseTree,
  toolbar = null,
  emptyState,
}: RoomViewerContentBodyProps) {
  const { t } = useLingui();
  const ownsPadding = Boolean(tree) || Boolean(toolbar);
  const grid = (
    <FolderGridView
      previewData={previewData}
      folders={currentItems.folders}
      documents={currentItems.documents}
      sections={currentItems.sections}
      parentId={currentItems.parentId}
      onFolderClick={navigateToFolder}
      folderStats={folderStats}
      onDownload={handleDownload}
      onFolderDownload={handleFolderDownload}
      downloadDisabled={(id) => isDownloading(id)}
      linkId={linkId}
      viewId={viewId}
      isPreview={isPreview}
      previewToken={previewToken}
      domain={domain}
      domainKey={domainKey}
      layout={contentLayout}
      showLastUpdatedDate={showLastUpdatedDate}
      bare={ownsPadding}
      emptyState={emptyState}
      isLoading={isAwaitingPreview}
    />
  );

  const contentColumn = (
    <div className="flex w-full min-w-0 flex-col gap-6">
      {toolbar}
      {grid}
    </div>
  );

  return (
    <div className="bg-background text-foreground min-h-0 flex-1 rounded-t-xl shadow-sm">
      <ScaffoldContainer size="full" className="px-0">
        <ScaffoldSection isFullWidth className="h-full px-0 py-0 first:pt-0">
          <ScaffoldSectionContent>
            {tree ? (
              <>
                <button
                  type="button"
                  aria-label={t`Close folder tree`}
                  onClick={onCloseTree}
                  className="fixed inset-0 z-30 cursor-default bg-black/50 lg:hidden"
                />
                <div
                  className={cn(
                    "flex items-start gap-6 sm:gap-8",
                    VIEWER_GUTTER,
                    "py-6 sm:py-8",
                  )}
                >
                  <aside
                    aria-label={t`Folder tree`}
                    className="max-lg:bg-background w-80 max-w-[85vw] shrink-0 self-start max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-40 max-lg:flex max-lg:h-dvh max-lg:flex-col max-lg:overflow-y-auto max-lg:border-r max-lg:shadow-xl lg:sticky lg:top-[101px] lg:max-h-[calc(100svh-125px)] lg:w-72 lg:overflow-y-auto"
                  >
                    {tree}
                  </aside>
                  {contentColumn}
                </div>
              </>
            ) : toolbar ? (
              <div className={cn(VIEWER_CONTENT, "flex flex-col gap-6")}>
                {toolbar}
                {grid}
              </div>
            ) : (
              grid
            )}
          </ScaffoldSectionContent>
        </ScaffoldSection>
      </ScaffoldContainer>
    </div>
  );
}
