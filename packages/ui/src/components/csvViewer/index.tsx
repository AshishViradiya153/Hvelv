"use client";

import "@glideapps/glide-data-grid/dist/index.css";

import * as React from "react";

import { useRemoteText } from "../../hooks/useRemoteBody";
import { cn } from "../../lib/utils";
import { SheetSkeleton } from "../sheetSkeleton";
import { formatViewerFileName } from "../viewerToolbarZoom";
import { CSV_PREVIEW_MAX_BYTES, CSV_PREVIEW_MAX_CHARS } from "./constants";
import { CsvViewerSurface } from "./csvViewerSurface";
import { useCsvViewerIsDark } from "./hooks/useCsvViewerGrid";
import { defaultDelimitedFileName } from "./lib/csvViewerUtils";

export function CsvViewerPreview({
  className,
  fileName,
  onClose,
  onDownload,
  isDownloading = false,
  src,
  skeleton = true,
  onReady,
}: {
  className?: string | undefined;
  fileName?: string | undefined;
  onClose?: (() => void) | undefined;
  onDownload?: (() => void) | undefined;
  isDownloading?: boolean | undefined;
  src: string;
  skeleton?: boolean | undefined;
  onReady?: (() => void) | undefined;
}) {
  const isDark = useCsvViewerIsDark();
  const { data: csvText, error: loadError } = useRemoteText(src, "CSV", {
    maxBytes: CSV_PREVIEW_MAX_BYTES,
  });
  const displayFileName = React.useMemo(
    () =>
      formatViewerFileName(
        fileName,
        src,
        defaultDelimitedFileName(fileName, src),
      ),
    [fileName, src],
  );
  const fileKey = React.useMemo(
    () => `${src}::${displayFileName}`,
    [displayFileName, src],
  );

  const tooLarge = csvText !== null && csvText.length > CSV_PREVIEW_MAX_CHARS;
  const fatalError =
    loadError ?? (tooLarge ? "This CSV is too large to preview." : undefined);

  const onReadyEvent = React.useEffectEvent(() => onReady?.());
  React.useLayoutEffect(() => {
    if (tooLarge || (fatalError && csvText === null)) onReadyEvent();
  }, [tooLarge, fatalError, csvText]);

  if (tooLarge || (fatalError && csvText === null)) {
    return (
      <div className={cn("flex h-full min-h-0 flex-col", className)}>
        <div className="bg-muted/30 text-muted-foreground flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm">
          <div className="text-foreground font-medium">
            Unable to display CSV
          </div>
          <div>{fatalError}</div>
        </div>
      </div>
    );
  }

  if (csvText === null) {
    if (!skeleton) {
      return (
        <div
          className={cn("h-full min-h-0 flex-1", className)}
          aria-busy
          aria-label="Loading CSV"
        />
      );
    }
    return (
      <div className={cn("flex h-full min-h-0 flex-col", className)}>
        <SheetSkeleton isDark={isDark} />
      </div>
    );
  }

  return (
    <CsvViewerSurface
      key={fileKey}
      className={className}
      data={csvText}
      fileName={displayFileName}
      fileKey={fileKey}
      onClose={onClose}
      onDownload={onDownload}
      isDownloading={isDownloading}
      skeleton={skeleton}
      onReady={onReady}
    />
  );
}
