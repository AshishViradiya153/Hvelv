"use client";

import { useMemo } from "react";

import {
  calculateChartTotalPages,
  forVersion,
  placeholderPagePoints,
  toPageDurationPoints,
  toSpreadsheetDuration,
  type DocumentTypeFlags,
  type PageDuration,
  type PageDurationPoint,
} from "@/features/analytics/shared/utils/analytics.ts";

import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";

/** Placeholder rows are synthetic; never show them as a table. */
export function canShowPageWiseTimes(
  data: PageDurationPoint[],
  isPlaceholder: boolean,
): boolean {
  return data.length > 0 && !isPlaceholder;
}

export interface ChartPayload {
  data: PageDurationPoint[];
  versionNumber: number | null;
  isPlaceholder: boolean;
}

export interface ChartOptions {
  pageDuration: PageDuration[] | undefined | null;
  pageDurationLoading: boolean;
  documentPageCount: number | null;
  versionPageCount: number | null;
  versionNumber: number | null;
  documentTypeFlags: DocumentTypeFlags;
  documentContentType: string | null | undefined;
  documentType: string | null | undefined;
  sheetNames: string[] | null | undefined;
}

export function useChartData({
  pageDuration,
  pageDurationLoading,
  documentPageCount,
  versionPageCount,
  versionNumber,
  documentTypeFlags,
  documentContentType,
  documentType,
  sheetNames,
}: ChartOptions): ChartPayload {
  const messages = useAnalyticsChartMessages();

  return useMemo(() => {
    if (pageDurationLoading) {
      const totalPages = calculateChartTotalPages(
        documentTypeFlags,
        sheetNames,
        versionPageCount,
        documentPageCount,
        0,
      );

      if (totalPages > 0) {
        const placeholderHint = placeholderPagePoints(
          totalPages,
          documentContentType,
          sheetNames,
          documentType,
          messages.translate,
        );
        return { data: placeholderHint, versionNumber, isPlaceholder: true };
      }
      return { data: [], versionNumber, isPlaceholder: false };
    }

    if (documentTypeFlags.isSpreadsheet) {
      const data = toSpreadsheetDuration(
        forVersion(pageDuration, versionNumber),
        documentPageCount,
        versionPageCount,
        documentContentType,
        sheetNames,
        messages.translate,
      );
      return { data, versionNumber, isPlaceholder: false };
    }

    const data = toPageDurationPoints(
      forVersion(pageDuration, versionNumber),
      documentPageCount,
      versionPageCount,
      {
        translate: messages.translate,
        formatPageLabel: (pageNumber) =>
          messages.getPageLabel(
            documentTypeFlags,
            documentContentType,
            sheetNames,
            pageNumber,
          ),
      },
    );

    return { data, versionNumber, isPlaceholder: false };
  }, [
    pageDuration,
    pageDurationLoading,
    documentPageCount,
    versionPageCount,
    versionNumber,
    documentTypeFlags,
    documentContentType,
    documentType,
    sheetNames,
    messages,
  ]);
}
