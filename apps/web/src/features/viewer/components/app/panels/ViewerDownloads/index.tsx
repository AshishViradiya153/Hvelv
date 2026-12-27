"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { DataTable } from "@hvelv/ui/components/dataTable/tableCore";
import { Download, RefreshCw } from "@hvelv/ui/components/icons";
import { useDataTable } from "@hvelv/ui/hooks/useDataTable";
import { cn } from "@hvelv/ui/lib/utils";

import { ViewerTabsNav } from "@/features/viewer/components/app/chrome/nav/RootTab";
import { useViewerRootTabs } from "@/features/viewer/components/app/chrome/nav/rootTabs";
import {
  VIEWER_CONTENT,
  VIEWER_STICKY_TABS,
} from "@/features/viewer/components/app/chrome/nav/viewerLayout";
import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";
import { mintAndTriggerDownload } from "@/features/viewer/components/downloads/downloadClient";
import {
  DownloadEmptyContent,
  DownloadEmptyState,
} from "@/features/viewer/components/downloads/DownloadEmptyState";
import {
  useBusyIds,
  useSharedDownloadColumns,
  type DownloadColumnsApi,
} from "@/features/viewer/components/downloads/downloadTableColumns";
import type { DownloadJob } from "@/features/viewer/components/downloads/types";

import { mintViewerDownloadUrl } from "./useDownloadsList";

type ViewerDownloadsProps = {
  linkId: string;
  viewId?: string | undefined;
  viewAssetToken?: string | undefined;
  downloads: DownloadJob[];
  highlightJobId?: string | null | undefined;
  isLoading: boolean;
  isFetching?: boolean | undefined;
  error?: unknown;
  refresh: (options?: { notify?: boolean | undefined }) => Promise<void>;
  hasDownloadableItems?: boolean | undefined;
  onBulkDownload?: (() => void) | undefined;
};

export function ViewerDownloads({
  linkId,
  viewId,
  viewAssetToken,
  downloads,
  highlightJobId,
  isLoading,
  isFetching = false,
  error,
  refresh,
  hasDownloadableItems = false,
  onBulkDownload,
}: ViewerDownloadsProps) {
  const tabs = useViewerRootTabs();
  const {
    downloadsActive,
    downloadsActiveCount,
    onContentClick,
    onDownloadsClick,
    showDownloads,
    showUploads,
    uploadsActive,
    onUploadsClick,
    showTasks,
    tasksActive,
    onTasksClick,
  } = tabs;
  const { t, i18n } = useLingui();
  const translate = useMemo(() => msgTr(i18n), [i18n]);
  const messages = useViewerMessages();
  const { busyIds, markBusy, clearBusy } = useBusyIds();

  const fetchUrl = useCallback(
    async (item: DownloadJob) => {
      if (!viewId || !viewAssetToken) {
        toast.error(messages.viewSessionNotFound);
        return;
      }
      markBusy(item.id);
      try {
        await mintAndTriggerDownload({
          mint: () =>
            mintViewerDownloadUrl({
              linkId,
              viewId,
              viewAssetToken,
              jobId: item.id,
              translate,
            }),
          fallbackName: item.fileName ?? "download.zip",
        });
        await refresh();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : t`Download failed`);
      } finally {
        clearBusy(item.id);
      }
    },
    [
      linkId,
      viewId,
      viewAssetToken,
      messages.viewSessionNotFound,
      markBusy,
      clearBusy,
      refresh,
      t,
      translate,
    ],
  );

  const api = useMemo<DownloadColumnsApi>(
    () => ({
      onFetchUrl: (item) => void fetchUrl(item),
      isBusy: (item) => busyIds.has(item.id),
    }),
    [fetchUrl, busyIds],
  );

  const columns = useSharedDownloadColumns(api);

  const ordered = useMemo(() => {
    if (!highlightJobId) return downloads;
    const found = downloads.find((d) => d.id === highlightJobId);
    if (!found) return downloads;
    return [found, ...downloads.filter((d) => d.id !== highlightJobId)];
  }, [downloads, highlightJobId]);

  const { table } = useDataTable({
    data: ordered,
    columns,
    getRowId: (row) => row.id,
    pageCount: 1,
    shallow: true,
    initialState: {
      pagination: { pageIndex: 0, pageSize: 50 },
      sorting: [],
    },
  });

  if (!viewId || !viewAssetToken) {
    return (
      <div className="text-muted-foreground flex min-h-[50svh] items-center justify-center p-6 text-sm">
        {messages.viewSessionNotFound}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className={cn("bg-background shrink-0", VIEWER_STICKY_TABS)}>
        <ViewerTabsNav
          downloadsActive={downloadsActive}
          downloadsActiveCount={downloadsActiveCount}
          onContentClick={onContentClick}
          onDownloadsClick={onDownloadsClick}
          showDownloads={showDownloads}
          showUploads={showUploads}
          uploadsActive={uploadsActive}
          onUploadsClick={onUploadsClick}
          showTasks={showTasks}
          tasksActive={tasksActive}
          onTasksClick={onTasksClick}
          actions={
            <div className="flex shrink-0 items-center gap-1.5">
              {hasDownloadableItems && onBulkDownload ? (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Download />}
                  text={t`Download`}
                  onClick={onBulkDownload}
                  tooltip={t`Download zip`}
                  className="h-7"
                  innerClassName={"gap-1 text-xs font-medium [&_svg]:size-3.5"}
                />
              ) : null}
              <Button
                size="sm"
                variant="secondary"
                icon={<RefreshCw />}
                text={t`Refresh`}
                onClick={() => void refresh({ notify: true })}
                tooltip={t`Refresh downloads`}
                className="h-7"
                innerClassName={"gap-1 text-xs font-medium [&_svg]:size-3.5"}
              />
            </div>
          }
        />
      </div>

      <div className={cn("flex flex-col gap-4", VIEWER_CONTENT)}>
        <TableSectionHeader
          icon={Download}
          title={t`Downloads`}
          count={downloads.length}
          countSkeleton={isLoading && downloads.length === 0}
          className="mb-0"
        />
        {error ? (
          <div role="alert" className="text-destructive text-xs">
            {t`Downloads could not be loaded.`}
          </div>
        ) : null}
        <div className="min-h-0 flex-1">
          <DataTable
            table={table}
            getRowId={(row) => row.id}
            hidePagination
            aria-busy={isLoading || isFetching || undefined}
            isLoading={isLoading && downloads.length === 0}
            skeletonRowCount={4}
            emptyState={
              error ? null : downloads.length === 0 && !isLoading ? (
                <DownloadEmptyState />
              ) : (
                <DownloadEmptyContent />
              )
            }
          >
            {isLoading && downloads.length === 0 ? (
              <span role="status" className="sr-only">
                {t`Loading downloads…`}
              </span>
            ) : null}
          </DataTable>
        </div>
      </div>
    </div>
  );
}
