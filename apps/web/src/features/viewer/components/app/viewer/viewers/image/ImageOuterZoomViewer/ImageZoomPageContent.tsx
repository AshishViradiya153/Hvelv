"use client";

import { useLayoutEffect, type RefObject } from "react";

import { ViewerErrorCard } from "@/features/viewer/components/app/chrome/shell/boot/ViewerErrorCard";
import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";

import { useImageZoomContent } from "./useImageZoomContent";

type Props = {
  file: string;
  linkId?: string | null | undefined;
  loadedImagesRef: RefObject<Set<string>>;
  zoom: number;
  maxWidth: number;
  viewportSize: { width: number; height: number };
  imageSidePaddingPx: number;
  imageGapPx: number;
  onReady?: (() => void) | undefined;
};

export function ImageZoomPageContent({
  file,
  linkId,
  loadedImagesRef,
  zoom,
  maxWidth,
  viewportSize,
  imageSidePaddingPx,
  imageGapPx,
  onReady,
}: Props) {
  const messages = useViewerMessages();
  const {
    displaySrc,
    handleImageLoad,
    handleImageError,
    imageError,
    showSkeleton: waiting,
    size,
    canvas,
  } = useImageZoomContent({
    file,
    linkId,
    loadedImagesRef,
    zoom,
    maxWidth,
    viewportSize,
    imageSidePaddingPx,
    imageGapPx,
  });

  useLayoutEffect(() => {
    if (!waiting || imageError) onReady?.();
  }, [waiting, imageError, onReady]);

  if (imageError) {
    return (
      <ViewerErrorCard
        className="min-h-0 flex-1"
        title={messages.fileLoadTitle}
        description={messages.fileLoadDescription}
      />
    );
  }

  return (
    <div
      className="flex min-h-full min-w-full items-center justify-center"
      style={{
        width: `${canvas.width}px`,
        height: `${canvas.height}px`,
        paddingTop: `${imageSidePaddingPx}px`,
        paddingBottom: `${imageGapPx}px`,
        paddingLeft: `${imageSidePaddingPx}px`,
        paddingRight: `${imageSidePaddingPx}px`,
        opacity: waiting ? 0 : 1,
      }}
      aria-busy={waiting}
    >
      <div className="relative select-none">
        <div
          className="relative flex items-center justify-center"
          style={{ width: size.width, height: size.height }}
        >
          {/* eslint-disable @next/next/no-img-element -- drag handling needs a plain img, see above */}
          <img
            src={displaySrc}
            alt={messages.documentImageAlt}
            className="block max-w-none shrink-0 select-none"
            draggable={false}
            onDragStart={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            style={{
              width: `${size.width}px`,
              height: `${size.height}px`,
              userSelect: "none",
            }}
            loading="eager"
            fetchPriority="high"
            onLoad={handleImageLoad}
            onError={handleImageError}
          />
          {/* eslint-enable @next/next/no-img-element */}
        </div>
      </div>
    </div>
  );
}
