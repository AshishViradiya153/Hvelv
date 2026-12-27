"use client";

import { useCallback, useMemo } from "react";

import { readNumericValue } from "@/features/analytics/shared/playback/playbackDropoff";
import {
  calculateChartTotalPages,
  getDocumentTypeFlags,
  placeholderPagePoints,
  type PageDuration,
} from "@/features/analytics/shared/utils/analytics.ts";
import type { DocVersion } from "@/features/content/server";

import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";
import { isPageUnmeasured, pageObservationKey } from "./pageObservations";

interface ChartOptions {
  versions: DocVersion[];
  effectiveVersionNumbers: number[] | null;
  pageDuration: PageDuration[];
  pageDurationLoading: boolean;
  pageDurationError: Error | null;
  documentPageCount: number | null;
  documentContentType?: string | null | undefined;
  documentType?: string | null | undefined;
}

export function useChartData({
  versions,
  effectiveVersionNumbers,
  pageDuration,
  pageDurationLoading,
  pageDurationError,
  documentPageCount,
  documentContentType,
  documentType,
}: ChartOptions) {
  const messages = useAnalyticsChartMessages();

  const versionsMap = useMemo(
    () => new Map(versions.map((version) => [version.versionNumber, version])),
    [versions],
  );

  const selectedVersions = useMemo(
    () =>
      effectiveVersionNumbers !== null
        ? effectiveVersionNumbers
            .map((vn) => versionsMap.get(vn))
            .filter((v): v is DocVersion => v !== undefined)
        : [],
    [versionsMap, effectiveVersionNumbers],
  );

  const measuredVersions = useMemo(() => {
    if (pageDuration.length === 0) {
      return new Set<number>();
    }
    const versionsSet = new Set<number>();
    pageDuration.forEach((p) => {
      if (p.versionNumber !== undefined) {
        versionsSet.add(p.versionNumber);
      }
    });
    return versionsSet;
  }, [pageDuration]);

  const transformMultiVersion = useCallback(
    (
      pageDuration: PageDuration[],
      versionNumbers: number[],
      documentPageCount: number | null,
      selectedVersions: DocVersion[],
      measuredVersions: Set<number>,
      documentContentType: string | null | undefined,
      documentType: string | null | undefined,
    ) => {
      const allVersions = versionNumbers;
      const measuredVersionNumbers = allVersions.filter((vn) =>
        measuredVersions.has(vn),
      );

      if (measuredVersionNumbers.length === 0) {
        return {
          data: [] as Array<Record<string, string | number>>,
          dataKeys: [] as string[],
          hasData: false,
          allSelectedVersions: allVersions,
          unmeasured: new Set<string>(),
        };
      }

      const flags = getDocumentTypeFlags(documentType, documentContentType);
      const sheetNames = selectedVersions[0]?.sheetsName || null;

      const allSheetNames =
        selectedVersions.find(
          (selectedVersion) => selectedVersion.sheetsName.length > 0,
        )?.sheetsName || sheetNames;

      const maxPageCount = Math.max(
        ...selectedVersions.map(
          (selectedVersion) => selectedVersion.pageCount ?? 0,
        ),
        documentPageCount ?? 0,
      );
      const totalPages = calculateChartTotalPages(
        flags,
        allSheetNames,
        maxPageCount,
        documentPageCount,
        10,
      );

      const pageVersionMap = new Map<number, Map<number, number>>();
      const unmeasured = new Set<string>();

      pageDuration.forEach((p) => {
        const pageNumber = Number.parseInt(p.pageNumber, 10) || 0;
        const versionNumber = p.versionNumber ?? 0;
        const duration = Math.round(p.sumDuration / 1000);

        let byVersion = pageVersionMap.get(pageNumber);
        if (!byVersion) {
          byVersion = new Map();
          pageVersionMap.set(pageNumber, byVersion);
        }
        byVersion.set(versionNumber, duration);
      });

      const data = Array.from({ length: totalPages }, (_, index) => {
        const pageNumber = index + 1;

        const pageLabel = messages.getPageLabel(
          flags,
          documentContentType,
          allSheetNames,
          pageNumber,
        );

        const pageRecord: Record<string, string | number> = {
          page: pageLabel,
        };

        allVersions.forEach((versionNumber) => {
          const versionKey = `v${versionNumber}`;
          const measured = pageVersionMap.get(pageNumber)?.get(versionNumber);
          if (measured === undefined) {
            unmeasured.add(pageObservationKey(pageLabel, versionNumber));
          }
          pageRecord[versionKey] = measured ?? 0;
        });

        return pageRecord;
      });

      const dataKeys = allVersions.map((vn) => `v${vn}`);

      return {
        data,
        dataKeys,
        hasData: true,
        allSelectedVersions: allVersions,
        measuredVersions: measuredVersionNumbers,
        unmeasured,
      };
    },
    [messages],
  );

  const chartRows = useMemo(() => {
    const flags = getDocumentTypeFlags(documentType, documentContentType);

    const sheetNamesForPlaceholder =
      selectedVersions[0]?.sheetsName || versions[0]?.sheetsName || null;

    const allSheetNamesForPlaceholder =
      selectedVersions.find(
        (selectedVersion) => selectedVersion.sheetsName.length > 0,
      )?.sheetsName ||
      versions.find((version) => version.sheetsName.length > 0)?.sheetsName ||
      sheetNamesForPlaceholder;

    const maxPageCount = Math.max(
      ...selectedVersions.map(
        (selectedVersion) => selectedVersion.pageCount ?? 0,
      ),
      ...versions.map((version) => version.pageCount ?? 0),
      documentPageCount ?? 0,
    );
    const totalPages = calculateChartTotalPages(
      flags,
      allSheetNamesForPlaceholder,
      maxPageCount,
      documentPageCount,
      10,
    );

    if (!effectiveVersionNumbers || effectiveVersionNumbers.length === 0) {
      return {
        data: placeholderPagePoints(
          totalPages,
          documentContentType,
          sheetNamesForPlaceholder,
          documentType,
          messages.translate,
        ),
        isPlaceholder: true,
        showSelectMessage: true,
        isError: false,
        hasNoMeasuredData: false,
        dataKeys: [] as string[],
        unmeasured: new Set<string>(),
      };
    }

    if (pageDurationLoading) {
      return {
        data: placeholderPagePoints(
          totalPages,
          documentContentType,
          sheetNamesForPlaceholder,
          documentType,
          messages.translate,
        ),
        isPlaceholder: true,
        showSelectMessage: false,
        isError: false,
        hasNoMeasuredData: false,
        dataKeys: [] as string[],
        unmeasured: new Set<string>(),
      };
    }

    if (pageDurationError) {
      return {
        data: placeholderPagePoints(
          totalPages,
          documentContentType,
          sheetNamesForPlaceholder,
          documentType,
          messages.translate,
        ),
        isPlaceholder: true,
        showSelectMessage: false,
        isError: true,
        dataKeys: [] as string[],
        unmeasured: new Set<string>(),
      };
    }

    const transformed = transformMultiVersion(
      pageDuration,
      effectiveVersionNumbers,
      documentPageCount,
      selectedVersions,
      measuredVersions,
      documentContentType,
      documentType,
    );

    if (!transformed.hasData) {
      const sheetNamesWhenEmpty =
        selectedVersions[0]?.sheetsName || versions[0]?.sheetsName || null;
      return {
        data: placeholderPagePoints(
          totalPages,
          documentContentType,
          sheetNamesWhenEmpty,
          documentType,
          messages.translate,
        ),
        isPlaceholder: true,
        showSelectMessage: false,
        isError: false,
        hasNoMeasuredData: true,
        dataKeys: transformed.dataKeys,
        allSelectedVersions: transformed.allSelectedVersions,
        measuredVersions: transformed.measuredVersions || [],
        unmeasured: new Set<string>(),
      };
    }

    return {
      data: transformed.data,
      isPlaceholder: false,
      showSelectMessage: false,
      isError: false,
      hasNoMeasuredData: false,
      dataKeys: transformed.dataKeys,
      allSelectedVersions: transformed.allSelectedVersions,
      measuredVersions: transformed.measuredVersions,
      unmeasured: transformed.unmeasured,
    };
  }, [
    pageDuration,
    pageDurationLoading,
    pageDurationError,
    documentPageCount,
    selectedVersions,
    versions,
    effectiveVersionNumbers,
    transformMultiVersion,
    measuredVersions,
    documentContentType,
    documentType,
    messages.translate,
  ]);

  const pageDurations = useMemo(() => {
    if (
      !chartRows.data.length ||
      chartRows.isPlaceholder ||
      !effectiveVersionNumbers ||
      effectiveVersionNumbers.length !== 1
    ) {
      return [];
    }
    const [version] = effectiveVersionNumbers;
    if (version === undefined) return [];
    return chartRows.data
      .filter(
        (item) =>
          !isPageUnmeasured(chartRows.unmeasured, String(item.page), version),
      )
      .map((item) => ({
        page: String(item.page),
        duration: readNumericValue(item[`v${version}`]),
      }));
  }, [
    chartRows.data,
    chartRows.isPlaceholder,
    chartRows.unmeasured,
    effectiveVersionNumbers,
  ]);

  return { chartRows, pageDurations, selectedVersions, measuredVersions };
}

export type ChartPayload = ReturnType<typeof useChartData>["chartRows"];
