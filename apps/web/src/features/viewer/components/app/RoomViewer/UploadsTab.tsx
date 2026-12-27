"use client";

import * as React from "react";

import type { PlanKey } from "@hvelv/stripe/catalog";
import { cn } from "@hvelv/ui/lib/utils";

import { ViewerTabsNav } from "@/features/viewer/components/app/chrome/nav/RootTab";
import { useViewerRootTabs } from "@/features/viewer/components/app/chrome/nav/rootTabs";
import {
  VIEWER_CONTENT,
  VIEWER_STICKY_TABS,
} from "@/features/viewer/components/app/chrome/nav/viewerLayout";
import { buildUploadBreadcrumbs } from "@/features/viewer/components/app/chrome/shell/header/buildUploadBreadcrumbs";
import { ViewerCrumbRow } from "@/features/viewer/components/app/chrome/shell/header/ViewerCrumbRow";
import { UploadsSurface } from "@/features/viewer/components/app/panels/ViewerUploads/UploadsSurface";
import { useViewerUploadsEngine } from "@/features/viewer/components/app/panels/ViewerUploads/useViewerUploadsEngine";

type UploadsTabProps = {
  linkId: string;
  description?: string | null | undefined;
  organizationName?: string | null | undefined;
  initialManagePermissions: readonly string[] | null | undefined;
  allowFolderUpload: boolean;
  uploadPlanKey?: PlanKey | null | undefined;
  onUploadBusyChange?: ((busy: boolean) => void) | undefined;
  uploadEngineEnabled?: boolean | undefined;
  className?: string | undefined;
  viewerId?: string | null | undefined;
};

export function UploadsTab({
  linkId,
  description = null,
  organizationName = null,
  initialManagePermissions,
  allowFolderUpload,
  uploadPlanKey = null,
  onUploadBusyChange,
  uploadEngineEnabled = true,
  className,
  viewerId = null,
}: UploadsTabProps) {
  const tabs = useViewerRootTabs();
  const engine = useViewerUploadsEngine({
    linkId,
    initialPermissions: initialManagePermissions,
    allowFolderUpload,
    uploadEnabled: uploadEngineEnabled,
    uploadPlanKey,
    viewerId,
  });

  const uploadBusy = engine.isUploading || engine.isUploadProgressOpen;
  React.useEffect(() => {
    onUploadBusyChange?.(uploadBusy);
    return () => onUploadBusyChange?.(false);
  }, [uploadBusy, onUploadBusyChange]);

  const uploadCrumbs = React.useMemo(() => {
    if (!allowFolderUpload) return [];
    const current =
      engine.currentFolderId !== "root"
        ? (engine.folders.find((f) => f.id === engine.currentFolderId) ?? null)
        : null;
    return buildUploadBreadcrumbs(
      engine.currentFolderId,
      engine.folders,
      current,
    );
  }, [allowFolderUpload, engine.currentFolderId, engine.folders]);

  const scrollTop = () => {
    if (typeof window !== "undefined") window.scrollTo(0, 0);
  };

  return (
    <div className={cn("relative flex min-h-0 flex-1 flex-col", className)}>
      <div className={cn("bg-background shrink-0", VIEWER_STICKY_TABS)}>
        <ViewerTabsNav
          downloadsActive={false}
          onContentClick={tabs.onContentClick}
          onDownloadsClick={tabs.onDownloadsClick}
          showDownloads={tabs.showDownloads}
          showUploads
          uploadsActive
          onUploadsClick={scrollTop}
          showTasks={tabs.showTasks}
          onTasksClick={tabs.onTasksClick}
        />
      </div>
      {allowFolderUpload ? (
        <ViewerCrumbRow
          breadcrumbs={uploadCrumbs}
          navigateToFolder={(id) => engine.applyFolderChange(id ?? "root")}
          bleed
        />
      ) : null}
      <div
        className={cn("flex min-h-0 w-full flex-1 flex-col", VIEWER_CONTENT)}
      >
        <UploadsSurface
          engine={engine}
          linkId={linkId}
          organizationName={organizationName}
          description={description}
          showFolderBreadcrumb={false}
          isDataroom
        />
      </div>
    </div>
  );
}
