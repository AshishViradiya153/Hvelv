"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  getDocumentTypeFlags,
  getImageTypeLabel,
  getNotionTypeLabel,
  getSpreadsheetTypeLabel,
  type DocumentTypeFlags,
} from "@/features/analytics/shared/utils/analytics.ts";

export function useAnalyticsChartMessages() {
  const { t, i18n } = useLingui();
  const translate = useMemo(() => msgTr(i18n), [i18n]);

  return useMemo(() => {
    const duration = t`Duration`;
    const uniqueViewers = t`Unique Viewers`;
    const playbackCount = t`Playback Count`;
    const sheets = t`Sheets`;
    const pages = t`Pages`;
    const timeMinSec = t`Time (min:sec)`;
    const timeAxis = t`Time`;
    const viewersCount = t`Viewers | Count`;

    const getXAxisLabel = (
      flags: DocumentTypeFlags,
      contentType: string | null | undefined,
      sheetNames: string[] | null | undefined,
    ): string => {
      if (flags.isImage && contentType) {
        return getImageTypeLabel(contentType, translate);
      }
      if (flags.isSpreadsheet && contentType) {
        const hasMultipleSheets = sheetNames && sheetNames.length > 1;
        return hasMultipleSheets
          ? sheets
          : getSpreadsheetTypeLabel(contentType, translate);
      }
      if (flags.isNotion) {
        return getNotionTypeLabel(translate);
      }
      if (flags.isLink) {
        return t`Link`;
      }
      return pages;
    };

    const getPageLabel = (
      flags: DocumentTypeFlags,
      contentType: string | null | undefined,
      sheetNames: string[] | null | undefined,
      pageNumber: number,
    ): string => {
      const hasSheetNames = sheetNames && sheetNames.length > 0;
      const spreadsheetTypeLabel = contentType
        ? getSpreadsheetTypeLabel(contentType, translate)
        : t`Sheet`;
      const imageTypeLabel = contentType
        ? getImageTypeLabel(contentType, translate)
        : t`Image`;

      if (flags.isSpreadsheet && hasSheetNames) {
        const sheetName = sheetNames[pageNumber - 1];
        return sheetName || t`${spreadsheetTypeLabel} #${pageNumber}`;
      }
      if (flags.isSpreadsheet && !hasSheetNames) {
        return spreadsheetTypeLabel;
      }
      if (flags.isImage) {
        return imageTypeLabel;
      }
      if (flags.isNotion) {
        return getNotionTypeLabel(translate);
      }
      if (flags.isLink) {
        return t`Link`;
      }
      return t`Page ${pageNumber}`;
    };

    const versionMetricLabel = (
      version: number | undefined,
      metric: "unique" | "playback",
    ) => {
      const metricLabel = metric === "unique" ? uniqueViewers : playbackCount;
      return version != null ? t`v${version} ${metricLabel}` : metricLabel;
    };

    return {
      duration,
      uniqueViewers,
      playbackCount,
      sheets,
      pages,
      timeMinSec,
      timeAxis,
      viewersCount,
      pageViewDuration: t`Page View Duration`,
      viewDuration: t`View Duration`,
      versionViewDuration: (version: number) => t`v${version} View Duration`,
      timePerPage: t`Time Per Page (average seconds per visit)`,
      viewDurationAvgPerVisit: t`View Duration (average seconds per visit)`,
      playbackDropoffGraph: t`Playback Dropoff Graph`,
      coreMetrics: t`Core Metrics`,
      devices: t`Devices`,
      devicesOsBrowsers: t`Devices · OS · Browsers`,
      operatingSystems: t`Operating Systems`,
      browsers: t`Browsers`,
      views: t`Views`,
      viewsOverTime: t`Views over time`,
      downloadsOverTime: t`Downloads over time`,
      downloadsOverTimeHint: t`Downloads by external viewers across data rooms and standalone document links. Verified viewer applies only while a data room is selected; the email-selection viewer filter does not apply to this chart.`,
      downloadsDataTruncated: t`Some rows were omitted by the query limit; the chart and totals are incomplete.`,
      downloads: t`Downloads`,
      downloadActions: t`Download actions`,
      visitors: t`Visitors`,
      newVisitors: t`New visitors`,
      returningVisitors: t`Returning visitors`,
      day: t`Day`,
      week: t`Week`,
      month: t`Month`,
      granularity: t`Chart interval`,
      tooManyBuckets: t`Too many intervals for this date range`,
      weekOf: (label: string) => t`Week of ${label}`,
      viewsOverTimeHint: t`Unique document views per time interval across the selected versions. New and returning are based on a visitor's first view.`,
      gettingData: t`Getting data...`,
      loading: t`Loading...`,
      errorLoadingData: t`Error loading data`,
      noViewsYet: t`No views yet`,
      failedLoadPageViewData: t`Failed to load page view data`,
      noPageViewData: t`No page view data available`,
      placeholderHint: t`Placeholder data`,
      loadedHint: t`Real data will appear here when loaded`,
      selectVersion: t`Select version`,
      noData: t`No data`,
      chooseVersionAbove: t`Choose a version above`,
      noViewsForVersion: t`No views recorded for this version yet`,
      excludeInternalVisitors: t`Exclude internal visitors`,
      primaryVersion: t`Primary version`,
      mediaLength: t`Media length`,
      timeViewed: t`Time viewed`,
      totalViews: t`Total Views`,
      totalViewsHint: t`Total number of unique document views in the selected time period.`,
      avgCompletionSheetsHint: t`Average percentage of sheets viewed per visit. Calculated as (sheets viewed / total sheets) × 100 for each view, then averaged.`,
      avgCompletionPagesHint: t`Average percentage of pages viewed per visit. Calculated as (pages viewed / total pages) × 100 for each view, then averaged.`,
      avgDurationSheetsHint: t`Average time spent viewing the document per visit, calculated across all sheets.`,
      avgDurationPagesHint: t`Average time spent viewing the document per visit, calculated across all pages.`,
      totalViewTimeSheetsHint: t`Total time spent viewing the document across all visits in the selected time period, summed across all sheets.`,
      totalViewTimePagesHint: t`Total time spent viewing the document across all visits in the selected time period, summed across all pages.`,
      avgCompletionMediaHint: t`Average percentage of content watched per visit. Calculated as (unique seconds watched / total length) × 100 for each view, then averaged.`,
      avgDurationMediaHint: t`Average time spent viewing the content per visit.`,
      totalViewTimeMediaHint: t`Total time spent viewing the content across all visits (includes replays).`,
      pageFallback: t`Page -`,
      chartImageLoading: t`Loading...`,
      imageNotAvailable: t`Image not available`,
      pagePreviewAlt: (label: string) => t`${label} preview`,
      muted: t`muted`,
      soundOn: t`sound on`,
      fullscreen: t`fullscreen`,
      windowed: t`windowed`,
      tabFocused: t`tab focused`,
      tabBlurred: t`tab blurred`,
      noViews: t`No Views`,
      viewsVisits: t`Views / Visits`,
      averageViewCompletionPct: t`Average view completion %`,
      avgViewedPct: t`Avg Viewed %`,
      totalAverageViewDuration: t`Total average view duration`,
      totalTimeSpentViewing: t`Total time spent viewing`,
      viewTime: t`View time`,
      versionListTimePerPageTitle: (version: string) =>
        t`v${version} Time Per Page (average seconds per visit)`,
      versionViewDurationTitle: (version: string) =>
        t`v${version} View Duration (average seconds per visit)`,
      versionDropoffTitle: (version: string) =>
        t`v${version} Playback Dropoff Graph`,
      versionViewDurationShort: (version: number) =>
        t`v${version} View Duration`,
      playbackTooltipPlaceholder: t`Placeholder - real data loads here`,
      avgCompletionImageHint: (label: string) =>
        t`Average percentage of ${label} views per visit. Calculated as (views / total ${label}) × 100 for each view, then averaged.`,
      avgCompletionNotionHint: (label: string) =>
        t`Average percentage of ${label} views per visit. Calculated as (views / total ${label}) × 100 for each view, then averaged.`,
      avgCompletionLinkHint: (label: string) =>
        t`Average percentage of ${label} views per visit. Calculated as (views / total ${label}) × 100 for each view, then averaged.`,
      avgDurationImageHint: (label: string) =>
        t`Average time spent viewing the ${label} per visit.`,
      avgDurationNotionHint: (label: string) =>
        t`Average time spent viewing the ${label} per visit.`,
      avgDurationLinkHint: (label: string) =>
        t`Average time spent viewing the ${label} per visit.`,
      totalViewTimeImageHint: (label: string) =>
        t`Total time spent viewing the ${label} across all visits in the selected time period.`,
      totalViewTimeNotionHint: (label: string) =>
        t`Total time spent viewing the ${label} across all visits in the selected time period.`,
      totalViewTimeLinkHint: (label: string) =>
        t`Total time spent viewing the ${label} across all visits in the selected time period.`,
      getXAxisLabel,
      getPageLabel,
      versionMetricLabel,
      getDocumentTypeFlags,
      translate,
    };
  }, [t, translate]);
}
