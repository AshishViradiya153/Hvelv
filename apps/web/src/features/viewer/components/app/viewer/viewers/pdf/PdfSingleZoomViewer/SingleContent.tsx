"use client";

import type { ReactElement } from "react";

import {
  CustomFieldsForm,
  type CustomField,
} from "@/features/viewer/components/app/panels/CustomFieldsForm";
import type { HighlightMatch } from "@/features/viewer/components/app/viewer/viewers/pdf/PdfHighlightOverlay";

import { SinglePageImage } from "./SinglePageImage";

type PageMetadata =
  | {
      width?: number | undefined;
      height?: number | undefined;
      scaleFactor?: number | undefined;
      originalWidth?: number | undefined;
      originalHeight?: number | undefined;
    }
  | null
  | undefined;

interface PdfZoomContentProps {
  isCustomFieldsPage: boolean;
  customFields: CustomField[] | null | undefined;
  viewId?: string | undefined;
  assetToken?: string | null | undefined;
  linkId: string;
  currentPageImage: string | null;
  currentPage: number;
  displayWidthPx: number;
  displayHeightPx: number;
  enableSearch: boolean;
  highlightMatches: HighlightMatch[];
  pageMetadata: PageMetadata;
  errorTitle: string;
  errorDescription: string;
  onLoadedChange: (loaded: boolean) => void;
  hasPageLinks: boolean;
  pageLinkAreas: ReactElement[];
}

export function SingleContent({
  isCustomFieldsPage,
  customFields,
  viewId,
  assetToken,
  linkId,
  currentPageImage,
  currentPage,
  displayWidthPx,
  displayHeightPx,
  enableSearch,
  highlightMatches,
  pageMetadata,
  errorTitle,
  errorDescription,
  onLoadedChange,
  hasPageLinks,
  pageLinkAreas,
}: PdfZoomContentProps) {
  if (isCustomFieldsPage) {
    return customFields && customFields.length > 0 && viewId ? (
      <CustomFieldsForm
        customFields={customFields}
        viewId={viewId}
        assetToken={assetToken}
        linkId={linkId}
        onComplete={() => {}}
      />
    ) : null;
  }

  return (
    <div className="relative select-none">
      {currentPageImage ? (
        <SinglePageImage
          key={currentPageImage}
          src={currentPageImage}
          linkId={linkId}
          currentPage={currentPage}
          displayWidthPx={displayWidthPx}
          displayHeightPx={displayHeightPx}
          enableSearch={enableSearch}
          highlightMatches={highlightMatches}
          pageMetadata={pageMetadata}
          useMapName={hasPageLinks ? `#page-map-${currentPage}` : undefined}
          errorTitle={errorTitle}
          errorDescription={errorDescription}
          onLoadedChange={onLoadedChange}
        />
      ) : null}

      {hasPageLinks && (
        <map name={`page-map-${currentPage}`}>{pageLinkAreas}</map>
      )}
    </div>
  );
}
