"use client";

import * as React from "react";

import { useElementSize } from "../hooks/useElementSize";
import { cn } from "../lib/utils";
import {
  contentWidth,
  displaySize,
  scrollSize,
  type NaturalSize,
} from "../lib/viewerSize";
import { Skeleton } from "./skeleton";
import { ViewerDownloadBtn } from "./viewerDownloadBtn";
import {
  ViewerPreviewToolbar,
  ViewerToolbarSeparator,
  ViewerToolbarZoomControls,
} from "./viewerToolbar";
import {
  formatViewerFileName,
  IMAGE_VIEWER_ZOOM_OPTIONS,
  type ImageViewerZoomLevel,
} from "./viewerToolbarZoom";

const VIEWPORT_PADDING = 24;

function ImageViewerToolbar({
  fileName,
  onClose,
  onDownload,
  zoom,
  onZoomChange,
}: {
  fileName?: string | undefined;
  onClose?: (() => void) | undefined;
  onDownload?: (() => void) | undefined;
  zoom: ImageViewerZoomLevel;
  onZoomChange: (zoom: ImageViewerZoomLevel) => void;
}) {
  return (
    <ViewerPreviewToolbar
      fileName={fileName}
      srLabel="Image preview"
      onClose={onClose}
    >
      <ViewerToolbarZoomControls
        options={IMAGE_VIEWER_ZOOM_OPTIONS}
        zoom={zoom}
        onZoomChange={onZoomChange}
      />
      {onDownload ? (
        <>
          <ViewerToolbarSeparator />
          <ViewerDownloadBtn onClick={onDownload} />
        </>
      ) : null}
    </ViewerPreviewToolbar>
  );
}

function ImageViewerSurface({
  className,
  fileName,
  onClose,
  onDownload,
  src,
}: {
  className?: string | undefined;
  fileName: string;
  onClose?: (() => void) | undefined;
  onDownload?: (() => void) | undefined;
  src: string;
}) {
  const [zoom, setZoom] = React.useState<ImageViewerZoomLevel>(1);
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string>();
  const [natural, setNatural] = React.useState<NaturalSize>();
  const {
    ref: viewportRef,
    width: viewportWidth,
    height: viewportHeight,
  } = useElementSize<HTMLDivElement>({ layout: true, measure: "rect" });
  const viewport = React.useMemo(
    () => ({ width: viewportWidth, height: viewportHeight }),
    [viewportWidth, viewportHeight],
  );

  const maxWidth = React.useMemo(
    () =>
      viewport.width > 0
        ? contentWidth(viewport.width, VIEWPORT_PADDING, 0)
        : 0,
    [viewport.width],
  );

  const size = React.useMemo(() => {
    if (!natural || !maxWidth) return undefined;

    return displaySize({
      natural,
      contentWidth: maxWidth,
      zoom,
    });
  }, [natural, maxWidth, zoom]);

  const canvas = React.useMemo(() => {
    if (!size || !viewport.width || !viewport.height) {
      return viewport;
    }

    return scrollSize({
      viewport,
      display: size,
      padding: VIEWPORT_PADDING,
    });
  }, [size, viewport]);

  const isImageVisible = !isLoading && Boolean(size);

  return (
    <div
      data-slot="image-viewer"
      className={cn(
        "bg-background flex h-full min-h-0 w-full flex-col overflow-hidden",
        className,
      )}
    >
      <ImageViewerToolbar
        fileName={fileName}
        onClose={onClose}
        onDownload={onDownload}
        zoom={zoom}
        onZoomChange={setZoom}
      />
      <div
        ref={viewportRef}
        aria-busy={isLoading || undefined}
        className="bg-muted/20 relative min-h-0 flex-1 overflow-auto"
      >
        {isLoading ? (
          <div className="absolute inset-0 flex items-center justify-center p-8">
            <Skeleton className="aspect-4/3 h-[min(520px,60vh)] w-full max-w-4xl rounded-md" />
          </div>
        ) : null}
        {loadError ? (
          <div className="text-muted-foreground flex h-full items-center justify-center p-6 text-center text-sm">
            <div className="space-y-2">
              <div className="text-foreground font-medium">
                Unable to display image
              </div>
              <div>{loadError}</div>
            </div>
          </div>
        ) : (
          <div
            className="box-border flex min-h-full min-w-full items-center justify-center"
            style={{
              width: canvas.width,
              height: canvas.height,
              padding: VIEWPORT_PADDING,
            }}
          >
            <img
              src={src}
              alt={fileName}
              draggable={false}
              className={cn(
                "block max-w-none shrink-0 transition-opacity duration-150 select-none",
                isImageVisible ? "opacity-100" : "opacity-0",
              )}
              style={
                size
                  ? {
                      width: size.width,
                      height: size.height,
                    }
                  : undefined
              }
              onLoad={(event) => {
                const image = event.currentTarget;
                setNatural({
                  width: image.naturalWidth,
                  height: image.naturalHeight,
                });
                setIsLoading(false);
                setLoadError(undefined);
              }}
              onError={() => {
                setIsLoading(false);
                setLoadError("The image could not be loaded.");
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export function ImageViewerPreview({
  className,
  fileName,
  onClose,
  onDownload,
  src,
}: {
  className?: string | undefined;
  fileName?: string | undefined;
  onClose?: (() => void) | undefined;
  onDownload?: (() => void) | undefined;
  src: string;
}) {
  const displayFileName = React.useMemo(
    () => formatViewerFileName(fileName, src, "image"),
    [fileName, src],
  );

  if (!src.trim()) {
    return (
      <div className={cn("flex h-full min-h-0 flex-col", className)}>
        <div className="bg-muted/30 text-muted-foreground flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm">
          <div className="text-foreground font-medium">
            No image file available
          </div>
        </div>
      </div>
    );
  }

  return (
    <ImageViewerSurface
      key={src}
      className={className}
      fileName={displayFileName}
      onClose={onClose}
      onDownload={onDownload}
      src={src}
    />
  );
}
