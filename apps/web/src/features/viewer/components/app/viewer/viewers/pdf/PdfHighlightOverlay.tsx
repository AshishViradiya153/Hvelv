"use client";

import * as React from "react";

import {
  getPdfPageDimensions,
  pdfToImageCoords,
  type PageMetadata,
} from "@/lib/utils/pdfCoordinates";

export interface HighlightMatch {
  pageNumber: number;
  bbox: {
    x: number; // PDF points
    y: number; // PDF points
    width: number;
    height: number;
  };
  isActive?: boolean | undefined;
}

interface PdfHighlightOverlayProps {
  matches: HighlightMatch[];
  currentPage: number;
  pageMetadata?: PageMetadata | null | undefined;
  imageWidth: number;
  imageHeight: number;
  className?: string | undefined;
}

export function PdfHighlightOverlay({
  matches,
  currentPage,
  pageMetadata,
  imageWidth,
  imageHeight,
  className,
}: PdfHighlightOverlayProps) {
  const pageMatches = React.useMemo(
    () => matches.filter((m) => m.pageNumber === currentPage),
    [matches, currentPage],
  );

  const pdfDimensions = React.useMemo(() => {
    if (!pageMetadata) {
      return { width: 612, height: 792 }; // Default letter size
    }
    return getPdfPageDimensions(pageMetadata);
  }, [pageMetadata]);

  const highlightRects = React.useMemo(() => {
    if (pageMatches.length === 0 || !pageMetadata) {
      return [];
    }

    return pageMatches.map((match) => {
      const imageBbox = pdfToImageCoords({
        pdfBbox: match.bbox,
        pdfPageWidth: pdfDimensions.width,
        pdfPageHeight: pdfDimensions.height,
        imageWidth,
        imageHeight,
      });

      return {
        ...imageBbox,
        isActive: match.isActive ?? false,
      };
    });
  }, [pageMatches, pdfDimensions, imageWidth, imageHeight, pageMetadata]);

  if (highlightRects.length === 0) {
    return null;
  }

  return (
    <div className={`pointer-events-none absolute inset-0 ${className}`}>
      {highlightRects.map((rect, index) => {
        const key = `highlight-${index}-${rect.x}-${rect.y}-${rect.width}-${rect.height}`;
        return (
          <div
            key={key}
            className={`absolute transition-all duration-200 ${
              rect.isActive
                ? "bg-warning/70 z-30 shadow-[0_0_0_3px_var(--color-warning)]"
                : "bg-warning/50 z-20"
            }`}
            style={{
              left: `${rect.x}px`,
              top: `${rect.y}px`,
              width: `${rect.width}px`,
              height: `${rect.height}px`,
              borderRadius: "2px",
            }}
          />
        );
      })}
    </div>
  );
}
