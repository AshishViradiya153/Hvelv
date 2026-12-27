"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { ViewerFileLoadError } from "@/features/viewer/components/app/chrome/shell/boot/ViewerFileLoadError";
import { ViewerSkeleton } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSkeleton";
import {
  PdfHighlightOverlay,
  type HighlightMatch,
} from "@/features/viewer/components/app/viewer/viewers/pdf/PdfHighlightOverlay";
import { useRemintSrc } from "@/features/viewer/hooks/load/useRemintSrc";
import { useDelayedSkeleton } from "@/features/viewer/hooks/zoom/useDelayedSkeleton";

export interface PdfSingleZoomPageImageProps {
  src: string;
  linkId?: string | null | undefined;
  currentPage: number;
  displayWidthPx: number;
  displayHeightPx: number;
  enableSearch: boolean;
  highlightMatches: HighlightMatch[];
  pageMetadata:
    | {
        width?: number | undefined;
        height?: number | undefined;
        scaleFactor?: number | undefined;
        originalWidth?: number | undefined;
        originalHeight?: number | undefined;
      }
    | null
    | undefined;
  useMapName?: string | undefined;
  errorTitle: string;
  errorDescription: string;
  onLoadedChange: (loaded: boolean) => void;
}

export function SinglePageImage({
  src,
  linkId,
  currentPage,
  displayWidthPx,
  displayHeightPx,
  enableSearch,
  highlightMatches,
  pageMetadata,
  useMapName,
  errorTitle,
  errorDescription,
  onLoadedChange,
}: PdfSingleZoomPageImageProps) {
  const { t } = useLingui();
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);
  const assetSrc = useRemintSrc(src, linkId);

  const waiting = !loaded && !errored;
  const showSkeleton = useDelayedSkeleton(waiting);

  // Reset load state synchronously when the source changes.
  const [prevAssetSrc, setPrevAssetSrc] = useState(assetSrc.src);
  if (assetSrc.src !== prevAssetSrc) {
    setPrevAssetSrc(assetSrc.src);
    setLoaded(false);
    setErrored(false);
  }

  const onLoad = useCallback(() => {
    setLoaded(true);
    setErrored(false);
    onLoadedChange(true);
  }, [onLoadedChange]);

  const onError = useCallback(() => {
    if (!assetSrc.exhausted) {
      assetSrc.onError();
      return;
    }
    setErrored(true);
    setLoaded(false);
    onLoadedChange(false);
  }, [assetSrc, onLoadedChange]);

  if (showSkeleton) {
    return (
      <div className="flex h-full min-h-[50vh] w-full flex-1 flex-col">
        <ViewerSkeleton kind="pdf" />
        {/* eslint-disable @next/next/no-img-element -- hidden preload so onLoad clears the skeleton */}
        <img
          src={assetSrc.src}
          alt=""
          className="pointer-events-none absolute h-0 w-0 opacity-0"
          onLoad={onLoad}
          onError={onError}
        />
      </div>
    );
  }

  return (
    <div
      data-page-number={currentPage}
      className="relative flex items-center justify-center"
      style={{ width: displayWidthPx, height: displayHeightPx }}
    >
      <div className="relative z-0 select-none">
        {/* eslint-disable @next/next/no-img-element -- zoom/drag need a plain img, see above */}
        <img
          src={assetSrc.src}
          alt={t`Page ${currentPage}`}
          className="max-w-none object-contain select-none"
          draggable={false}
          onDragStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          style={{
            width: `${displayWidthPx}px`,
            height: `${displayHeightPx}px`,
            userSelect: "none",
          }}
          loading="eager"
          fetchPriority="high"
          decoding="sync"
          useMap={useMapName}
          onLoad={onLoad}
          onError={onError}
        />
        {/* eslint-enable @next/next/no-img-element */}
        {enableSearch && loaded && !errored && pageMetadata && (
          <PdfHighlightOverlay
            matches={highlightMatches}
            currentPage={currentPage}
            pageMetadata={pageMetadata}
            imageWidth={displayWidthPx}
            imageHeight={displayHeightPx}
            className="pointer-events-none z-20"
          />
        )}
      </div>

      {errored ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center">
          <div className="max-w-[560px] px-3">
            <ViewerFileLoadError
              title={errorTitle}
              description={errorDescription}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
