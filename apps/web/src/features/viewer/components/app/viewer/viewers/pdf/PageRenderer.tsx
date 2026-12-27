"use client";

import { memo, useCallback, useEffect, useEffectEvent, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { Skeleton } from "@hvelv/ui/components/skeleton";
import { cn } from "@hvelv/ui/lib/utils";

import type { PdfViewerPage } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/types";
import { useRemintSrc } from "@/features/viewer/hooks/load/useRemintSrc";
import { useDelayedSkeleton } from "@/features/viewer/hooks/zoom/useDelayedSkeleton";
import { isSafeLinkHref } from "@/features/viewer/shared/utils/links/linkHrefSafety";
import {
  getPdfLinkScaleFactor,
  scalePdfLinkCoords,
} from "@/features/viewer/shared/utils/links/pdfLinkCoordinates";

function PageSkeleton({
  width,
  height,
  className,
}: {
  width: number;
  height: number;
  className?: string | undefined;
}) {
  return (
    <div
      className={cn("relative flex items-center justify-center", className)}
      style={{ width, height }}
    >
      <Skeleton className="h-full w-full" style={{ width, height }} />
    </div>
  );
}

interface PageRendererProps {
  page: PdfViewerPage;
  pageImage: string;
  linkId?: string | null | undefined;
  displayWidthPx: number;
  displayHeightPx: number;
  onImageLoad: (pageNumber: number) => void;
  onImageLoadStart?: (() => void) | undefined;
  onImageError?: (() => void) | undefined;
  onLinkClick: (href: string, pageNumber: number) => void;
  isLoading?: boolean | undefined;
  searchHighlightOverlay?: React.ReactNode | undefined;
  priority?: boolean | undefined;
}

function PageRendererMainImage({
  pageNumber,
  pageImage,
  linkId,
  displayWidthPx,
  displayHeightPx,
  pageLinks,
  isLoading,
  priority,
  onImageLoad,
  onImageLoadStart,
  onImageError,
  searchHighlightOverlay,
}: {
  pageNumber: number;
  pageImage: string;
  linkId?: string | null | undefined;
  displayWidthPx: number;
  displayHeightPx: number;
  pageLinks?: PdfViewerPage["pageLinks"] | undefined;
  isLoading: boolean;
  priority: boolean;
  onImageLoad: (pageNumber: number) => void;
  onImageLoadStart?: (() => void) | undefined;
  onImageError?: (() => void) | undefined;
  searchHighlightOverlay?: React.ReactNode | undefined;
}) {
  const { t } = useLingui();
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const assetSrc = useRemintSrc(pageImage, linkId);
  const {
    src: recoverableSrc,
    exhausted: assetExhausted,
    onError: remintAssetOnError,
  } = assetSrc;

  const notifyLoadStart = useEffectEvent(() => {
    onImageLoadStart?.();
  });

  useEffect(() => {
    notifyLoadStart();
  }, []);

  const [prevRecoverableSrc, setPrevRecoverableSrc] = useState(recoverableSrc);
  if (recoverableSrc !== prevRecoverableSrc) {
    setPrevRecoverableSrc(recoverableSrc);
    setImageLoaded(false);
    setImageError(false);
  }

  const handleImageLoad = useCallback(() => {
    setImageLoaded(true);
    setImageError(false);
    onImageLoad(pageNumber);
  }, [onImageLoad, pageNumber]);

  const handleImageError = useCallback(() => {
    if (!assetExhausted) {
      remintAssetOnError();
      return;
    }
    setImageError(true);
    setImageLoaded(false);
    onImageError?.();
  }, [assetExhausted, remintAssetOnError, onImageError]);

  const isWaiting = isLoading || (!imageLoaded && !imageError);
  const showSkeleton = useDelayedSkeleton(isWaiting);

  return (
    <div
      className="relative"
      style={{
        width: displayWidthPx,
        height: displayHeightPx,
      }}
    >
      {showSkeleton ? (
        <div className="absolute inset-0 z-0 flex items-center justify-center">
          <PageSkeleton width={displayWidthPx} height={displayHeightPx} />
        </div>
      ) : null}

      <div
        className={`relative z-10 h-full w-full transition-opacity duration-200 ease-out ${
          imageLoaded ? "opacity-100" : "opacity-0"
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- signed page URL, not static asset */}
        <img
          src={recoverableSrc}
          alt={t`Page ${pageNumber}`}
          className="relative max-w-none object-contain select-none"
          draggable={false}
          onDragStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          style={{
            width: displayWidthPx,
            height: displayHeightPx,
            userSelect: "none",
          }}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "low"}
          decoding="async"
          useMap={
            pageLinks && pageLinks.length > 0
              ? `#page-map-${pageNumber}`
              : undefined
          }
          onLoad={handleImageLoad}
          onError={handleImageError}
        />
        {searchHighlightOverlay}
      </div>
    </div>
  );
}

export const PageRenderer = memo(function PageRenderer({
  page,
  pageImage,
  linkId,
  displayWidthPx,
  displayHeightPx,
  onImageLoad,
  onImageLoadStart,
  onImageError,
  onLinkClick,
  isLoading = false,
  searchHighlightOverlay,
  priority = false,
}: PageRendererProps) {
  const { t } = useLingui();
  return (
    <div className="relative flex w-full items-center justify-center">
      <PageRendererMainImage
        key={pageImage}
        pageNumber={page.pageNumber}
        pageImage={pageImage}
        linkId={linkId}
        displayWidthPx={displayWidthPx}
        displayHeightPx={displayHeightPx}
        pageLinks={page.pageLinks}
        isLoading={isLoading}
        priority={priority}
        onImageLoad={onImageLoad}
        onImageLoadStart={onImageLoadStart}
        onImageError={onImageError}
        searchHighlightOverlay={searchHighlightOverlay}
      />

      {page.pageLinks && page.pageLinks.length > 0 && (
        <map name={`page-map-${page.pageNumber}`}>
          {(() => {
            const areas = [];
            let linkIndex = 0;
            const scaleFactor = getPdfLinkScaleFactor(page, displayWidthPx);
            for (const link of page.pageLinks) {
              if (
                !link.href.trim() ||
                !link.coords ||
                !isSafeLinkHref(link.href)
              ) {
                continue;
              }
              const currentIndex = linkIndex++;
              const linkHref = link.href;
              const scaledCoords = scalePdfLinkCoords(link.coords, scaleFactor);

              if (!scaledCoords || scaledCoords.split(",").length !== 4) {
                continue;
              }

              const coordsArray = scaledCoords.split(",").map(Number);
              if (coordsArray.some(Number.isNaN)) continue;

              areas.push(
                <area
                  key={currentIndex}
                  shape="rect"
                  coords={scaledCoords}
                  href={linkHref}
                  aria-label={t`Link to ${linkHref}`}
                  style={{ cursor: "pointer" }}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onLinkClick(linkHref, page.pageNumber);
                  }}
                  target="_blank"
                  rel="noopener noreferrer"
                />,
              );
            }
            return areas;
          })()}
        </map>
      )}
    </div>
  );
});
