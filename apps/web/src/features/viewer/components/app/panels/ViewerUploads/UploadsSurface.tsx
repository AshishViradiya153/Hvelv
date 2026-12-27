"use client";

import type { ReactNode } from "react";

import { cn } from "@hvelv/ui/lib/utils";

import { CollectMyUploadsPanel } from "../CollectMyUploadsPanel";
import type { ViewerUploadsEngine } from "./useViewerUploadsEngine";
import { ViewerUploadChrome } from "./ViewerUploadChrome";

type UploadsSurfaceProps = {
  engine: ViewerUploadsEngine;
  linkId: string;
  organizationName?: string | null | undefined;
  description?: string | null | undefined;
  uploadLoading?: boolean | undefined;
  disabledFallback?: ReactNode | undefined;
  showFolderBreadcrumb?: boolean | undefined;
  isDataroom?: boolean | undefined;
  className?: string | undefined;
};

export function UploadsSurface({
  engine,
  linkId,
  organizationName = null,
  description = null,
  uploadLoading,
  disabledFallback,
  showFolderBreadcrumb = false,
  isDataroom = false,
  className,
}: UploadsSurfaceProps) {
  if (!engine.uploadEnabled) {
    return <>{disabledFallback ?? null}</>;
  }

  return (
    <div className={cn("relative flex min-h-0 flex-1 flex-col", className)}>
      <CollectMyUploadsPanel
        linkId={linkId}
        organizationName={organizationName}
        description={description}
        isDataroom={isDataroom}
        canReplace={engine.canReplace}
        canVersion={engine.canVersion}
        canDelete={engine.canDelete}
        uploads={engine.uploads}
        pageFolders={engine.pageFolders}
        pageCount={engine.pageCount}
        loading={engine.uploadsLoading}
        isPending={engine.uploadsPending}
        error={engine.uploadsError}
        onRetry={() => {
          void engine.uploadsRefetch();
          if (engine.allowFolderUpload) void engine.foldersQuery.refetch();
        }}
        onRefresh={() => {
          void engine.refreshMyUploads();
          if (engine.allowFolderUpload) void engine.foldersQuery.refetch();
        }}
        onReplace={engine.onStartReplace}
        onVersion={engine.onStartVersion}
        onDeleted={engine.handleDeleted}
        replacingId={engine.replaceDocumentId}
        onUpload={engine.onOpenUpload}
        uploadLoading={uploadLoading}
        currentFolderId={engine.currentFolderId}
        onFolderChange={engine.applyFolderChange}
        folders={engine.folders}
        foldersLoading={
          engine.allowFolderUpload && engine.foldersQuery.isPending
        }
        foldersError={Boolean(engine.foldersQuery.error)}
        allowFolderUpload={engine.allowFolderUpload}
        showFolderBreadcrumb={showFolderBreadcrumb}
        onCreateFolder={engine.handleCreateFolder}
        onCreateFolderForMove={engine.handleCreateFolderForMove}
        creatingFolder={engine.createFolderMutation.isPending}
        onQueryChange={engine.handleQueryChange}
        postUploadSignal={engine.postUploadSignal}
      />
      <ViewerUploadChrome engine={engine} showDragOverlay />
    </div>
  );
}
