"use client";

import { useCallback, useMemo } from "react";

import type { CoreMetric } from "@/components/metrics/CoreMetrics";
import {
  extractPageNumber,
  formatDurationSeconds,
  getDocumentTypeFlags,
  getImageTypeLabel,
  getLinkTypeLabel,
  getNotionTypeLabel,
  getSpreadsheetTypeLabel,
  type CoreMetrics,
} from "@/features/analytics/shared/utils/analytics.ts";
import type { DocVersion } from "@/features/content/server";
import { formatPercent } from "@/lib/utils/text/format";

import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";

interface MetricsOptions {
  documentType?: string | null | undefined;
  documentContentType?: string | null | undefined;
  versions: DocVersion[];
  selectedVersions: DocVersion[];
  metrics: CoreMetrics | null;
}

export function useMetrics({
  documentType,
  documentContentType,
  versions,
  selectedVersions,
  metrics,
}: MetricsOptions) {
  const messages = useAnalyticsChartMessages();

  const documentTypeFlags = useMemo(
    () => getDocumentTypeFlags(documentType, documentContentType),
    [documentType, documentContentType],
  );

  const { isImage, isSpreadsheet, isNotion, isLink } = documentTypeFlags;

  const sheetNames = useMemo(() => {
    if (!isSpreadsheet) return null;
    return selectedVersions[0]?.sheetsName || versions[0]?.sheetsName || null;
  }, [isSpreadsheet, selectedVersions, versions]);

  const imageTypeLabel = useMemo(() => {
    if (isImage && documentContentType) {
      return getImageTypeLabel(documentContentType, messages.translate);
    }
    return null;
  }, [isImage, documentContentType, messages]);

  const notionTypeLabel = useMemo(() => {
    if (isNotion) {
      return getNotionTypeLabel(messages.translate);
    }
    return null;
  }, [isNotion, messages]);

  const linkTypeLabel = useMemo(() => {
    if (isLink) {
      return getLinkTypeLabel(messages.translate);
    }
    return null;
  }, [isLink, messages]);

  const coreMetrics = useMemo<CoreMetric[]>(() => {
    return [
      {
        kind: "views",
        label: messages.viewsVisits,
        value: metrics ? metrics.totalViews.toLocaleString() : "—",
        tooltip: messages.totalViewsHint,
      },
      {
        kind: "completion",
        label: messages.averageViewCompletionPct,
        value: metrics ? formatPercent(metrics.avgCompletionPercentage) : "—",
        tooltip: isSpreadsheet
          ? messages.avgCompletionSheetsHint
          : isImage && imageTypeLabel
            ? messages.avgCompletionImageHint(imageTypeLabel)
            : isNotion && notionTypeLabel
              ? messages.avgCompletionNotionHint(notionTypeLabel)
              : isLink && linkTypeLabel
                ? messages.avgCompletionLinkHint(linkTypeLabel)
                : messages.avgCompletionPagesHint,
      },
      {
        kind: "duration",
        label: messages.totalAverageViewDuration,
        value: metrics
          ? formatDurationSeconds(
              metrics.avgDurationSeconds ?? metrics.avgDurationMinutes * 60,
            )
          : "—",
        tooltip: isSpreadsheet
          ? messages.avgDurationSheetsHint
          : isImage && imageTypeLabel
            ? messages.avgDurationImageHint(imageTypeLabel)
            : isNotion && notionTypeLabel
              ? messages.avgDurationNotionHint(notionTypeLabel)
              : isLink && linkTypeLabel
                ? messages.avgDurationLinkHint(linkTypeLabel)
                : messages.avgDurationPagesHint,
      },
      {
        kind: "totalTime",
        label: messages.totalTimeSpentViewing,
        value: metrics
          ? formatDurationSeconds(metrics.totalViewTimeSeconds)
          : "—",
        tooltip: isSpreadsheet
          ? messages.totalViewTimeSheetsHint
          : isImage && imageTypeLabel
            ? messages.totalViewTimeImageHint(imageTypeLabel)
            : isNotion && notionTypeLabel
              ? messages.totalViewTimeNotionHint(notionTypeLabel)
              : isLink && linkTypeLabel
                ? messages.totalViewTimeLinkHint(linkTypeLabel)
                : messages.totalViewTimePagesHint,
      },
    ];
  }, [
    metrics,
    messages,
    isSpreadsheet,
    isImage,
    imageTypeLabel,
    isNotion,
    notionTypeLabel,
    isLink,
    linkTypeLabel,
  ]);

  const xAxisLabel = useMemo(
    () =>
      messages.getXAxisLabel(
        documentTypeFlags,
        documentContentType,
        sheetNames,
      ),
    [messages, documentTypeFlags, documentContentType, sheetNames],
  );

  const xAxisTickFormatter = useCallback(
    (value: string) => {
      if (isNotion && value === getNotionTypeLabel(messages.translate)) {
        return "1";
      }
      if (
        isImage &&
        documentContentType &&
        value === getImageTypeLabel(documentContentType, messages.translate)
      ) {
        return "1";
      }
      if (isSpreadsheet && documentContentType) {
        const spreadsheetTypeLabel = getSpreadsheetTypeLabel(
          documentContentType,
          messages.translate,
        );
        if (value === spreadsheetTypeLabel) {
          return value; // Keep sheet type label for single sheets
        }
      }
      return extractPageNumber(value);
    },
    [isNotion, isImage, isSpreadsheet, documentContentType, messages],
  );

  return {
    documentTypeFlags,
    isImage,
    isSpreadsheet,
    isNotion,
    coreMetrics,
    xAxisLabel,
    xAxisTickFormatter,
  };
}
