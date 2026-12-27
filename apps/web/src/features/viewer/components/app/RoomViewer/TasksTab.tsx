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
import { ViewerTasksSurface } from "@/features/viewer/components/app/panels/ViewerTasks/ViewerTasksSurface";
import { useViewerUploadsEngine } from "@/features/viewer/components/app/panels/ViewerUploads/useViewerUploadsEngine";

type TasksTabProps = {
  linkId: string;
  description?: string | null | undefined;
  initialManagePermissions: readonly string[] | null | undefined;
  allowFolderUpload: boolean;
  uploadPlanKey?: PlanKey | null | undefined;
  onUploadBusyChange?: ((busy: boolean) => void) | undefined;
  uploadEngineEnabled?: boolean | undefined;
  className?: string | undefined;
  viewerId?: string | null | undefined;
};

/** Checklist from all sections attached to this link. */
export function TasksTab({
  linkId,
  description = null,
  initialManagePermissions,
  allowFolderUpload,
  uploadPlanKey = null,
  onUploadBusyChange,
  uploadEngineEnabled = true,
  className,
  viewerId = null,
}: TasksTabProps) {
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
          showUploads={tabs.showUploads}
          uploadsActive={false}
          onUploadsClick={tabs.onUploadsClick}
          showTasks
          tasksActive
          onTasksClick={scrollTop}
        />
      </div>
      <div
        className={cn("flex min-h-0 w-full flex-1 flex-col", VIEWER_CONTENT)}
      >
        <ViewerTasksSurface
          engine={engine}
          linkId={linkId}
          description={description}
        />
      </div>
    </div>
  );
}
