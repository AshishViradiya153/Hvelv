"use client";

import * as React from "react";

import { cn } from "@hvelv/ui/lib/utils";

import { ViewerRootTabsProvider } from "@/features/viewer/components/app/chrome/nav/rootTabs";
import { ViewerDownloads } from "@/features/viewer/components/app/panels/ViewerDownloads";
import { useDownloadsList } from "@/features/viewer/components/app/panels/ViewerDownloads/useDownloadsList";

import { RoomContent } from "../content/RoomContent";
import { TasksTab } from "../TasksTab";
import { UploadsTab } from "../UploadsTab";
import type { RoomViewerLayoutProps } from "./RoomViewerLayout.types";

export type RoomViewerTab = "content" | "uploads" | "tasks" | "downloads";

function shouldMountUploadEngine(
  tabActive: boolean,
  uploadBusy: boolean,
): boolean {
  return tabActive || uploadBusy;
}

function peerUploadEngineEnabled(peerBusy: boolean): boolean {
  return !peerBusy;
}

function readTabQuery(): RoomViewerTab {
  if (typeof window === "undefined") return "content";
  const params = new URLSearchParams(window.location.search);
  if (params.get("uploads") === "1") return "uploads";
  if (params.get("tasks") === "1") return "tasks";
  if (params.get("downloads") === "1") return "downloads";
  return "content";
}

function writeTabQuery(tab: RoomViewerTab) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.searchParams.delete("uploads");
  url.searchParams.delete("tasks");
  url.searchParams.delete("downloads");
  if (tab === "uploads") url.searchParams.set("uploads", "1");
  else if (tab === "tasks") url.searchParams.set("tasks", "1");
  else if (tab === "downloads") url.searchParams.set("downloads", "1");
  window.history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`);
}

export function RoomViewerLayout(
  props: RoomViewerLayoutProps & {
    uploadsTab?:
      | {
          enabled: boolean;
          description?: string | null | undefined;
          organizationName?: string | null | undefined;
          initialManagePermissions: readonly string[] | null | undefined;
          allowFolderUpload: boolean;
        }
      | undefined;
    tasksTab?:
      | {
          enabled: boolean;
          description?: string | null | undefined;
          initialManagePermissions: readonly string[] | null | undefined;
          allowFolderUpload: boolean;
        }
      | undefined;
    isPreview?: boolean | undefined;
    uploadPlanKey?: import("@hvelv/stripe/catalog").PlanKey | null | undefined;
  },
) {
  const {
    linkId,
    viewId,
    viewAssetToken,
    contentBlur,
    uploadsTab,
    tasksTab,
    isPreview = false,
    uploadPlanKey = null,
    viewerId = null,
  } = props;

  const [activeTab, setActiveTab] = React.useState<RoomViewerTab>(readTabQuery);
  const [highlightJobId, setHighlightJobId] = React.useState<string | null>(
    null,
  );
  /** Keep Downloads visible after export-open until jobs land or user leaves. */
  const [pinDownloadsTab, setPinDownloadsTab] = React.useState(false);
  const [uploadsBusy, setUploadsBusy] = React.useState(false);
  const [tasksBusy, setTasksBusy] = React.useState(false);
  const showUploadsTab = Boolean(uploadsTab?.enabled) && !isPreview;
  const showTasksTab = Boolean(tasksTab?.enabled) && !isPreview;

  React.useEffect(() => {
    const onPop = () => setActiveTab(readTabQuery());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const goTab = React.useCallback((tab: RoomViewerTab) => {
    writeTabQuery(tab);
    if (tab !== "downloads") setPinDownloadsTab(false);
    setActiveTab(tab);
  }, []);

  const openDownloads = React.useCallback(() => goTab("downloads"), [goTab]);
  const onDownloadsNavClick = React.useCallback(() => {
    setHighlightJobId(null);
    openDownloads();
  }, [openDownloads]);
  const closeDownloads = React.useCallback(() => goTab("content"), [goTab]);
  const openUploads = React.useCallback(() => goTab("uploads"), [goTab]);
  const openTasks = React.useCallback(() => goTab("tasks"), [goTab]);

  const downloadsList = useDownloadsList({
    linkId,
    viewId,
    viewAssetToken,
    enabled: Boolean(viewId && viewAssetToken),
  });
  const liveToken = downloadsList.activeToken ?? viewAssetToken;

  React.useEffect(() => {
    const onOpen = (e: Event) => {
      const jobId = (e as CustomEvent<{ jobId?: string | undefined }>).detail
        .jobId;
      setPinDownloadsTab(true);
      if (jobId) setHighlightJobId(jobId);
      openDownloads();
    };
    window.addEventListener("viewer-downloads:open", onOpen);
    return () => window.removeEventListener("viewer-downloads:open", onOpen);
  }, [openDownloads]);

  const showDownloadsTab =
    downloadsList.downloads.length > 0 || pinDownloadsTab;
  const effectiveTab: RoomViewerTab =
    activeTab === "uploads" && !showUploadsTab
      ? "content"
      : activeTab === "tasks" && !showTasksTab
        ? "content"
        : activeTab === "downloads" && !showDownloadsTab
          ? "content"
          : activeTab;

  const [prevEffectiveTab, setPrevEffectiveTab] = React.useState(effectiveTab);
  if (effectiveTab !== prevEffectiveTab) {
    setPrevEffectiveTab(effectiveTab);
    if (effectiveTab !== activeTab) {
      setActiveTab(effectiveTab);
      if (effectiveTab !== "downloads") setPinDownloadsTab(false);
    }
  }

  const prevTabWrittenRef = React.useRef(effectiveTab);
  React.useEffect(() => {
    if (prevTabWrittenRef.current === effectiveTab) return;
    prevTabWrittenRef.current = effectiveTab;
    writeTabQuery(effectiveTab);
  }, [effectiveTab]);

  const showDownloads = effectiveTab === "downloads";
  const showUploads = effectiveTab === "uploads";
  const showTasks = effectiveTab === "tasks";
  const showContent = effectiveTab === "content";

  const mountUploads =
    showUploadsTab && shouldMountUploadEngine(showUploads, uploadsBusy);
  const mountTasks =
    showTasksTab && shouldMountUploadEngine(showTasks, tasksBusy);

  const rootTabs = {
    downloadsActive: showDownloads,
    downloadsActiveCount: downloadsList.activeCount,
    onContentClick: closeDownloads,
    onDownloadsClick: onDownloadsNavClick,
    showDownloads: showDownloadsTab,
    showUploads: showUploadsTab,
    uploadsActive: showUploads,
    onUploadsClick: openUploads,
    showTasks: showTasksTab,
    tasksActive: showTasks,
    onTasksClick: openTasks,
  };

  return (
    <ViewerRootTabsProvider value={rootTabs}>
      <div className="flex min-h-0 w-full flex-1 flex-col">
        <div
          className={cn("flex min-h-0 min-w-0 flex-1 flex-col", contentBlur)}
        >
          <div
            className={cn(
              "flex min-h-0 min-w-0 flex-1 flex-col",
              !showContent && "hidden",
            )}
          >
            <RoomContent
              key={linkId}
              breadcrumbs={props.breadcrumbs}
              navigateToFolder={props.navigateToFolder}
              previewData={props.previewData}
              isAwaitingPreview={props.isAwaitingPreview}
              folderStats={props.folderStats}
              currentItems={props.currentItems}
              defaultContentLayout={props.contentLayout}
              downloads={{
                hasDownloadableItems: props.hasDownloadableItems,
                onBulkDownload: props.handleBulkDownload,
                exportNotifyEmail: props.exportNotifyEmail,
                onIndexDownload: props.handleIndexDownload,
                enableIndexFile: props.enableIndexFile,
              }}
            />
          </div>

          {mountUploads && uploadsTab ? (
            <div
              className={cn(
                "flex min-h-0 min-w-0 flex-1 flex-col",
                !showUploads && "hidden",
              )}
            >
              <UploadsTab
                key={`uploads-${linkId}`}
                linkId={linkId}
                description={uploadsTab.description}
                organizationName={uploadsTab.organizationName}
                initialManagePermissions={uploadsTab.initialManagePermissions}
                allowFolderUpload={uploadsTab.allowFolderUpload}
                uploadPlanKey={uploadPlanKey}
                onUploadBusyChange={setUploadsBusy}
                uploadEngineEnabled={peerUploadEngineEnabled(tasksBusy)}
                viewerId={viewerId}
              />
            </div>
          ) : null}

          {mountTasks && tasksTab ? (
            <div
              className={cn(
                "flex min-h-0 min-w-0 flex-1 flex-col",
                !showTasks && "hidden",
              )}
            >
              <TasksTab
                key={`tasks-${linkId}`}
                linkId={linkId}
                description={tasksTab.description}
                initialManagePermissions={tasksTab.initialManagePermissions}
                allowFolderUpload={tasksTab.allowFolderUpload}
                uploadPlanKey={uploadPlanKey}
                onUploadBusyChange={setTasksBusy}
                uploadEngineEnabled={peerUploadEngineEnabled(uploadsBusy)}
                viewerId={viewerId}
              />
            </div>
          ) : null}

          {showDownloadsTab ? (
            <div
              className={cn(
                "flex min-h-0 min-w-0 flex-1 flex-col",
                !showDownloads && "hidden",
              )}
            >
              <ViewerDownloads
                linkId={linkId}
                viewId={viewId}
                viewAssetToken={liveToken}
                downloads={downloadsList.downloads}
                highlightJobId={highlightJobId}
                isLoading={downloadsList.isLoading}
                isFetching={downloadsList.isFetching}
                error={downloadsList.error}
                refresh={downloadsList.refresh}
                hasDownloadableItems={props.hasDownloadableItems}
                onBulkDownload={props.handleBulkDownload}
              />
            </div>
          ) : null}
        </div>
      </div>
    </ViewerRootTabsProvider>
  );
}
