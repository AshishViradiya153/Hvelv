"use client";

import type { ComponentType, RefObject } from "react";
import type { DocumentProps, PageProps } from "react-pdf";
import type { OnItemClickArgs } from "react-pdf/dist/shared/types.js";

import { cn } from "@hvelv/ui/lib/utils";

const EXTERNAL_LINK_REL = "noopener noreferrer nofollow";

interface PdfDocumentCanvasProps {
  documentComponent: ComponentType<DocumentProps> | null;
  pageComponent: ComponentType<PageProps> | null;
  file: string;
  options?: DocumentProps["options"] | undefined;
  onLoadStart: () => void;
  onLoadSuccess: (pdf: unknown) => void;
  onLoadError: (error: Error) => void;
  onItemClick: (args: OnItemClickArgs) => void;
  onPassword: (updatePassword: (pw: string) => void, reason: number) => void;
  pageNumber: number;
  zoom: number;
  containerRef: RefObject<HTMLDivElement | null>;
  isFullscreen: boolean;
  blur: string;
}

export function PdfDocumentCanvas({
  documentComponent: Document,
  pageComponent: Page,
  file,
  options,
  onLoadStart,
  onLoadSuccess,
  onLoadError,
  onItemClick,
  onPassword,
  pageNumber,
  zoom,
  containerRef,
  isFullscreen,
  blur,
}: PdfDocumentCanvasProps) {
  return (
    <div
      ref={containerRef}
      className={cn(
        "relative flex h-full w-full items-center justify-center overflow-auto",
        isFullscreen && "max-h-dvh",
        blur,
      )}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {Document && Page && (
        <Document
          file={file}
          onLoadStart={onLoadStart}
          onLoadSuccess={onLoadSuccess}
          onLoadError={onLoadError}
          onItemClick={onItemClick}
          {...(options !== undefined ? { options } : {})}
          onPassword={onPassword}
          externalLinkRel={EXTERNAL_LINK_REL}
          externalLinkTarget="_blank"
          className="max-h-full max-w-full"
        >
          <Page
            pageNumber={pageNumber}
            className="shadow-lg"
            renderTextLayer={false}
            renderAnnotationLayer={false}
            scale={zoom}
          />
        </Document>
      )}
    </div>
  );
}
