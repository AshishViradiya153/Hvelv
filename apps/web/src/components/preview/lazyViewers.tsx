"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import { Search } from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { ViewerDownloadBtn } from "@hvelv/ui/components/viewerDownloadBtn";
import {
  ViewerPreviewToolbar,
  ViewerToolbarIconButton,
  ViewerToolbarSeparator,
  ViewerToolbarZoomControls,
} from "@hvelv/ui/components/viewerToolbar";
import { SHEET_VIEWER_ZOOM_OPTIONS } from "@hvelv/ui/components/viewerToolbarZoom";
import { cn } from "@hvelv/ui/lib/utils";

export { CsvViewerPreview } from "@hvelv/ui/csvViewer";

interface XlsxPreviewProps {
  className?: string | undefined;
  fileName?: string | undefined;
  onActiveSheetChange?:
    | ((activeSheetIndex: number | undefined, sheetCount: number) => void)
    | undefined;
  onClose?: (() => void) | undefined;
  onDownload?: (() => void) | undefined;
  isDownloading?: boolean | undefined;
  src: string;
  skeleton?: boolean | undefined;
  onReady?: (() => void) | undefined;
}

function XlsxPreviewChrome({
  className,
  fileName,
  onClose,
  onDownload,
  isDownloading,
}: Pick<
  XlsxPreviewProps,
  "className" | "fileName" | "onClose" | "onDownload" | "isDownloading"
>) {
  const { t } = useLingui();
  return (
    <div
      className={cn(
        "bg-background flex h-full min-h-0 flex-col overflow-hidden",
        className,
      )}
    >
      <ViewerPreviewToolbar
        fileName={fileName}
        srLabel={t`Spreadsheet preview`}
        onClose={onClose}
      >
        <ViewerToolbarZoomControls
          options={SHEET_VIEWER_ZOOM_OPTIONS}
          zoom={1}
          onZoomChange={() => {}}
          disabled
        />
        <ViewerToolbarSeparator />
        <ViewerDownloadBtn
          onClick={onDownload ?? (() => {})}
          loading={!onDownload || isDownloading}
        />
        <ViewerToolbarSeparator />
        <ViewerToolbarIconButton
          label={t`Search`}
          icon={<Search className="size-4" />}
          disabled
        />
      </ViewerPreviewToolbar>
      <div className="bg-muted/30 flex h-9 shrink-0 items-center gap-1 overflow-x-auto border-b px-3">
        <Skeleton className="h-6 w-16 rounded-md" />
        <Skeleton className="h-6 w-16 rounded-md" />
      </div>
      <div className="min-h-0 flex-1 p-4">
        <Skeleton className="h-full min-h-[240px] w-full rounded-md" />
      </div>
    </div>
  );
}

const XlsxViewerPreviewLazy = React.lazy(() =>
  import("@hvelv/ui/xlsxViewer").then((mod) => ({
    default: mod.XlsxViewerPreview,
  })),
);

const emptySubscribe = () => () => {};

export function XlsxViewerPreview(props: XlsxPreviewProps) {
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const chrome = <XlsxPreviewChrome {...props} />;
  if (!mounted) return chrome;

  return (
    <React.Suspense fallback={chrome}>
      <XlsxViewerPreviewLazy {...props} />
    </React.Suspense>
  );
}
