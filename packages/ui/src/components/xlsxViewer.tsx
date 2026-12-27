"use client";

import * as React from "react";
import {
  initWasm,
  useXlsxViewer,
  useXlsxViewerController,
  useXlsxViewerZoom,
  XlsxViewer,
  XlsxViewerProvider,
  type XlsxScrollerRenderProps,
  type XlsxTableHeaderMenuRenderProps,
} from "@extend-ai/react-xlsx";
import { useTheme } from "next-themes";

import { keyboardKey } from "@hvelv/shared/lib/keyboard";
import { MoreHorizontal } from "@hvelv/ui/components/icons";

import { useRemoteArrayBuffer } from "../hooks/useRemoteBody";
import { cn } from "../lib/utils";
import { XLSX_WASM_URL } from "../lib/xlsxWasm";
import { Button } from "./button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "./dropdownMenu";
import { SheetSkeleton } from "./sheetSkeleton";
import { Skeleton } from "./skeleton";
import { ViewerDownloadBtn } from "./viewerDownloadBtn";
import {
  ViewerPreviewToolbar,
  ViewerToolbarSeparator,
  ViewerToolbarZoomControls,
} from "./viewerToolbar";
import {
  formatViewerFileName,
  SHEET_VIEWER_ZOOM_OPTIONS,
  snapDiscreteZoom,
  type SheetViewerZoomLevel,
} from "./viewerToolbarZoom";
import { XlsxSearchPopover } from "./xlsxSearch";

const XLSX_SKELETON_COLUMN_COUNT = 6;
const XLSX_SKELETON_ROW_COUNT = 14;
const XLSX_MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024;

const wasmInitPromise = initWasm(XLSX_WASM_URL).then(
  () => null,
  (err: unknown) =>
    err instanceof Error
      ? err.message
      : "Failed to initialize the workbook engine.",
);

function mergeRefs(
  libraryRef: React.Ref<HTMLDivElement>,
  viewportRef: React.RefObject<HTMLDivElement | null>,
) {
  return (node: HTMLDivElement | null) => {
    viewportRef.current = node;

    if (typeof libraryRef === "function") {
      libraryRef(node);
      return;
    }

    if (libraryRef && typeof libraryRef === "object") {
      libraryRef.current = node;
    }
  };
}

function XlsxViewerZoomControls() {
  const { setZoomScale, zoomScale } = useXlsxViewerZoom();
  const zoom = React.useMemo(
    () => snapDiscreteZoom(SHEET_VIEWER_ZOOM_OPTIONS, zoomScale / 100),
    [zoomScale],
  );

  return (
    <ViewerToolbarZoomControls
      options={SHEET_VIEWER_ZOOM_OPTIONS}
      zoom={zoom}
      onZoomChange={(nextZoom: SheetViewerZoomLevel) =>
        setZoomScale(nextZoom * 100)
      }
    />
  );
}

function XlsxSheetTabs() {
  const { activeTabIndex, setActiveTabIndex, tabs } = useXlsxViewer();

  if (tabs.length <= 1) return null;

  return (
    <div className="bg-muted/30 flex shrink-0 gap-1 overflow-x-auto border-b px-3 py-2">
      {tabs.map((tab, index) => (
        <button
          key={tab.name}
          type="button"
          title={
            tab.visibility === "hidden"
              ? `${tab.name} (hidden)`
              : tab.visibility === "veryHidden"
                ? `${tab.name} (very hidden)`
                : tab.name
          }
          onClick={() => setActiveTabIndex(index)}
          className={cn(
            "shrink-0 rounded-md px-3 py-1 text-sm transition-colors",
            activeTabIndex === index
              ? "bg-background text-foreground font-medium shadow-xs"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {tab.name}
        </button>
      ))}
    </div>
  );
}

function XlsxFileTooLargeState({
  onDownload,
  isDownloading = false,
}: {
  onDownload?: (() => void) | undefined;
  isDownloading?: boolean | undefined;
}) {
  return (
    <div className="text-muted-foreground flex h-full items-center justify-center p-6 text-center text-sm">
      <div className="flex max-w-sm flex-col items-center gap-4">
        <div className="space-y-2">
          <div className="text-foreground font-medium">File too large</div>
          <div>
            This workbook exceeds the display limit. Download it to view the
            full file.
          </div>
        </div>
        {onDownload ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            text="Download workbook"
            disabled={isDownloading}
            onClick={onDownload}
          />
        ) : null}
      </div>
    </div>
  );
}

function useXlsxViewerIsDark() {
  const { resolvedTheme } = useTheme();
  return resolvedTheme === "dark";
}

function XlsxViewerGridSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-px overflow-hidden p-4 pt-3">
      <div className="flex gap-px">
        <Skeleton className="h-6 w-10 shrink-0 rounded-sm" />
        {Array.from({ length: XLSX_SKELETON_COLUMN_COUNT }, (_, index) => (
          <Skeleton
            key={`header-${index}`}
            className="h-6 min-w-24 flex-1 rounded-sm"
          />
        ))}
      </div>
      {Array.from({ length: XLSX_SKELETON_ROW_COUNT }, (_, rowIndex) => (
        <div key={`row-${rowIndex}`} className="flex gap-px">
          <Skeleton className="h-7 w-10 shrink-0 rounded-sm" />
          {Array.from({ length: XLSX_SKELETON_COLUMN_COUNT }, (_, colIndex) => (
            <Skeleton
              key={`cell-${rowIndex}-${colIndex}`}
              className="h-7 min-w-24 flex-1 rounded-sm"
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function XlsxViewerLoadingSkeleton({
  includeToolbar = true,
  isDark = false,
}: {
  includeToolbar?: boolean | undefined;
  isDark?: boolean | undefined;
}) {
  if (!includeToolbar) {
    return <XlsxViewerGridSkeleton />;
  }
  return <SheetSkeleton isDark={isDark} tabs />;
}

function WorkbookTableHeaderMenu({
  sortAscending,
  sortDescending,
  triggerProps,
}: XlsxTableHeaderMenuRenderProps) {
  const [open, setOpen] = React.useState(false);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          icon={<MoreHorizontal className="size-3.5" />}
          aria-label="Column actions"
          {...triggerProps}
          className={cn("size-6", triggerProps.className)}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="z-40 w-40">
        <DropdownMenuRadioGroup
          onValueChange={(value) => {
            if (value === "ascending") {
              sortAscending();
            } else {
              sortDescending();
            }
            setOpen(false);
          }}
        >
          <DropdownMenuRadioItem value="ascending">
            Sort ascending
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="descending">
            Sort descending
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function XlsxViewerToolbar({
  onClose,
  onDownload,
  isDownloading = false,
  searchOpen,
  onSearchOpenChange,
  viewportRef,
  fileKey,
}: {
  onClose?: (() => void) | undefined;
  onDownload?: (() => void) | undefined;
  isDownloading?: boolean | undefined;
  searchOpen?: boolean | undefined;
  onSearchOpenChange?: ((open: boolean) => void) | undefined;
  viewportRef: React.RefObject<HTMLDivElement | null>;
  fileKey: string;
}) {
  const { displayFileName } = useXlsxViewer();

  return (
    <>
      <ViewerPreviewToolbar
        fileName={displayFileName}
        srLabel="Spreadsheet preview"
        onClose={onClose}
      >
        <XlsxViewerZoomControls />
        {onDownload ? (
          <>
            <ViewerToolbarSeparator />
            <ViewerDownloadBtn loading={isDownloading} onClick={onDownload} />
          </>
        ) : null}
        <ViewerToolbarSeparator />
        <XlsxSearchPopover
          viewportRef={viewportRef}
          fileKey={fileKey}
          open={searchOpen}
          onOpenChange={onSearchOpenChange}
        />
      </ViewerPreviewToolbar>
      <XlsxSheetTabs />
    </>
  );
}

function XlsxViewportScroller({
  children,
  viewportProps,
  viewportRef,
}: {
  children: React.ReactNode;
  viewportProps: XlsxScrollerRenderProps["viewportProps"];
  viewportRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { className, ref, ...viewportRest } = viewportProps;

  return (
    <div className="relative min-h-0 min-w-0 flex-1">
      <div
        {...viewportRest}
        ref={mergeRefs(ref, viewportRef)}
        className={className}
      >
        {children}
      </div>
    </div>
  );
}

function XlsxWorkbookSurface({
  isDark,
  onClose,
  onDownload,
  isDownloading = false,
  fileKey,
  skeleton = true,
}: {
  isDark: boolean;
  onClose?: (() => void) | undefined;
  onDownload?: (() => void) | undefined;
  isDownloading?: boolean | undefined;
  fileKey: string;
  skeleton?: boolean | undefined;
}) {
  const { error } = useXlsxViewer();
  const viewportRef = React.useRef<HTMLDivElement | null>(null);
  const [searchOpen, setSearchOpen] = React.useState(false);

  const renderScroller = React.useCallback(
    ({ children, viewportProps }: XlsxScrollerRenderProps) => (
      <XlsxViewportScroller
        viewportProps={viewportProps}
        viewportRef={viewportRef}
      >
        {children}
      </XlsxViewportScroller>
    ),
    [],
  );

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (keyboardKey(event) !== "f") return;
      const target = event.target;
      if (
        !(target instanceof Element) ||
        !target.closest('[data-slot="xlsx-viewer"]')
      ) {
        return;
      }
      event.preventDefault();
      setSearchOpen((previous) => !previous);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const viewerToolbar = {
    showDefaultToolbar: false as const,
    toolbar: (
      <XlsxViewerToolbar
        onClose={onClose}
        onDownload={onDownload}
        isDownloading={isDownloading}
        searchOpen={searchOpen}
        onSearchOpenChange={setSearchOpen}
        viewportRef={viewportRef}
        fileKey={fileKey}
      />
    ),
  };

  return (
    <div
      data-slot="xlsx-viewer"
      className="relative min-h-0 flex-1 overflow-hidden"
    >
      <XlsxViewer
        experimentalCanvas
        allowResizeInReadOnly
        className="h-full w-full"
        isDark={isDark}
        readOnly
        rounded={false}
        {...viewerToolbar}
        fileTooLargeState={
          <XlsxFileTooLargeState
            onDownload={onDownload}
            isDownloading={isDownloading}
          />
        }
        loadingState={
          skeleton ? (
            <XlsxViewerLoadingSkeleton includeToolbar={false} isDark={isDark} />
          ) : (
            <div className="h-full min-h-0" aria-busy />
          )
        }
        renderScroller={renderScroller}
        errorState={
          <div className="text-muted-foreground flex h-full items-center justify-center p-6 text-sm">
            {error?.message ?? "Unable to display workbook."}
          </div>
        }
        renderTableHeaderMenu={(props) => (
          <WorkbookTableHeaderMenu {...props} />
        )}
      />
    </div>
  );
}

function XlsxWorkbookLoadedViewer({
  className,
  fileName,
  onClose,
  onDownload,
  isDownloading = false,
  onActiveSheetChange,
  workbookBuffer,
  fileKey,
  skeleton = true,
  onReady,
}: {
  className?: string | undefined;
  fileName: string;
  onClose?: (() => void) | undefined;
  onDownload?: (() => void) | undefined;
  isDownloading?: boolean | undefined;
  onActiveSheetChange?:
    | ((activeSheetIndex: number | undefined, sheetCount: number) => void)
    | undefined;
  workbookBuffer: ArrayBuffer;
  fileKey: string;
  skeleton?: boolean | undefined;
  onReady?: (() => void) | undefined;
}) {
  const isDark = useXlsxViewerIsDark();
  const controller = useXlsxViewerController(
    React.useMemo(
      () => ({
        allowResizeInReadOnly: true,
        file: workbookBuffer,
        fileName,
        maxFileSizeBytes: XLSX_MAX_FILE_SIZE_BYTES,
        readOnlyAboveBytes: 1,
        useWorker: true,
      }),
      [fileName, workbookBuffer],
    ),
  );

  const onActiveSheetChangeRef = React.useRef(onActiveSheetChange);
  React.useEffect(() => {
    onActiveSheetChangeRef.current = onActiveSheetChange;
  });
  const onActiveSheetChangeEvent = React.useEffectEvent(
    (index: number, count: number) => onActiveSheetChange?.(index, count),
  );
  const onReadyEvent = React.useEffectEvent(() => onReady?.());

  const notifiedReadyKeyRef = React.useRef<string | null>(null);
  React.useLayoutEffect(() => {
    if (
      !onActiveSheetChange ||
      notifiedReadyKeyRef.current === fileKey ||
      controller.isLoading
    ) {
      return;
    }
    notifiedReadyKeyRef.current = fileKey;
    const index = controller.activeTabIndex;
    const count = Math.max(1, controller.sheets.length);
    onActiveSheetChangeEvent(index, count);
  }, [
    fileKey,
    controller.isLoading,
    controller.activeTabIndex,
    controller.sheets.length,
    onActiveSheetChange,
  ]);

  React.useLayoutEffect(() => {
    if (!controller.isLoading) onReadyEvent();
  }, [controller.isLoading]);

  const bridgedController = React.useMemo(() => {
    if (!onActiveSheetChange) return controller;
    return {
      ...controller,
      setActiveTabIndex: (index: number) => {
        controller.setActiveTabIndex(index);
        onActiveSheetChangeRef.current?.(
          index,
          Math.max(1, controller.sheets.length),
        );
      },
      setActiveSheetIndex: (index: number) => {
        controller.setActiveSheetIndex(index);
        onActiveSheetChangeRef.current?.(
          index,
          Math.max(1, controller.sheets.length),
        );
      },
    };
  }, [controller, onActiveSheetChange]);

  return (
    <XlsxViewerProvider controller={bridgedController} isDark={isDark}>
      <div className={cn("flex h-full min-h-0 flex-col", className)}>
        <XlsxWorkbookSurface
          isDark={isDark}
          onClose={onClose}
          onDownload={onDownload}
          isDownloading={isDownloading}
          fileKey={fileKey}
          skeleton={skeleton}
        />
      </div>
    </XlsxViewerProvider>
  );
}

export function XlsxViewerPreview({
  className,
  fileName,
  onActiveSheetChange,
  onClose,
  onDownload,
  isDownloading = false,
  src,
  skeleton = true,
  onReady,
}: {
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
}) {
  const isDark = useXlsxViewerIsDark();
  const { data: workbookBuffer, error: loadError } = useRemoteArrayBuffer(
    src,
    "workbook",
    { maxBytes: XLSX_MAX_FILE_SIZE_BYTES },
  );
  const [wasmError, setWasmError] = React.useState<string | null>(null);

  React.useEffect(() => {
    void wasmInitPromise.then(setWasmError);
  }, []);

  const displayFileName = React.useMemo(
    () => formatViewerFileName(fileName, src, "workbook.xlsx"),
    [fileName, src],
  );
  const fileKey = React.useMemo(
    () => `${src}::${displayFileName}`,
    [displayFileName, src],
  );

  const loadErrorMessage = wasmError ?? loadError;
  const onReadyEvent = React.useEffectEvent(() => onReady?.());
  React.useLayoutEffect(() => {
    if (loadErrorMessage) onReadyEvent();
  }, [loadErrorMessage]);

  if (loadErrorMessage) {
    return (
      <div className={cn("flex h-full min-h-0 flex-col", className)}>
        <div className="bg-muted/30 text-muted-foreground flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm">
          <div className="text-foreground font-medium">
            Unable to display workbook
          </div>
          <div>{loadErrorMessage}</div>
        </div>
      </div>
    );
  }

  if (!workbookBuffer) {
    if (!skeleton) {
      return (
        <div
          className={cn("h-full min-h-0 flex-1", className)}
          aria-busy
          aria-label="Loading spreadsheet"
        />
      );
    }
    return (
      <div className={cn("flex h-full min-h-0 flex-col", className)}>
        <XlsxViewerLoadingSkeleton isDark={isDark} />
      </div>
    );
  }

  return (
    <XlsxWorkbookLoadedViewer
      className={cn("h-full min-h-0 flex-1", className)}
      fileName={displayFileName}
      onActiveSheetChange={onActiveSheetChange}
      onClose={onClose}
      onDownload={onDownload}
      isDownloading={isDownloading}
      workbookBuffer={workbookBuffer}
      fileKey={fileKey}
      skeleton={skeleton}
      onReady={onReady}
    />
  );
}
