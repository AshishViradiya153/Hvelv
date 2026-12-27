"use client";

import { cn } from "@hvelv/ui/lib/utils";

import { PdfNavigationControls } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfOuterZoomViewer/chrome/PdfNavigationControls";

import { PdfPagesList, type PdfPagesListProps } from "./PdfPagesList";

interface PdfScrollAreaProps extends PdfPagesListProps {
  blur: string;
  setParentRef: (node: HTMLDivElement | null) => void;
  pdfPageCount: number;
  maxPages: number;
  isLargeScreen: boolean;
  onPreviousPage: () => void;
  onNextPage: () => void;
}

export function PdfScrollArea({
  blur,
  setParentRef,
  pages,
  pageImagesMap,
  zoom,
  viewportWidth,
  currentPageNumber,
  onLinkClick,
  pdfPageCount,
  scrollContentWidthPx,
  pageBaseWidthScale,
  setPageScrollRef,
  hasCustomFieldsPage,
  customFields,
  viewId,
  assetToken,
  linkId,
  enableSearch,
  maxPages,
  isLargeScreen,
  onPreviousPage,
  onNextPage,
  search,
}: PdfScrollAreaProps) {
  return (
    <div
      className={cn("relative flex flex-1 overflow-hidden", "bg-background")}
    >
      <div
        ref={setParentRef}
        className={cn("h-full w-full overflow-auto", blur)}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <PdfPagesList
          pages={pages}
          pageImagesMap={pageImagesMap}
          zoom={zoom}
          viewportWidth={viewportWidth}
          currentPageNumber={currentPageNumber}
          onLinkClick={onLinkClick}
          pdfPageCount={pdfPageCount}
          scrollContentWidthPx={scrollContentWidthPx}
          pageBaseWidthScale={pageBaseWidthScale}
          setPageScrollRef={setPageScrollRef}
          hasCustomFieldsPage={hasCustomFieldsPage}
          customFields={customFields}
          viewId={viewId}
          assetToken={assetToken}
          linkId={linkId}
          enableSearch={enableSearch}
          search={search}
        />
      </div>
      <PdfNavigationControls
        currentPageNumber={currentPageNumber}
        maxPages={maxPages}
        isLargeScreen={isLargeScreen}
        onPreviousPage={onPreviousPage}
        onNextPage={onNextPage}
        enableSearch={enableSearch}
        search={search}
      />
    </div>
  );
}
