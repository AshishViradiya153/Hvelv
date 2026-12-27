"use client";

import { useMemo } from "react";

import { RedirectInfo } from "@/features/analytics/components/panels/RedirectInfo";
import type { UserAgent } from "@/features/analytics/hooks/query/overview/useViewUserAgent";
import type { LinkClick } from "@/features/analytics/hooks/query/visits/useViewLinkClicks";
import {
  getDocumentTypeFlags,
  getVersionNumber,
  toErrorOrNull,
  type DocumentTypeFlags,
  type PageDuration,
} from "@/features/analytics/shared/utils/analytics.ts";

import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";
import { ChartSection } from "./ChartSection";
import { DeviceInfoSection } from "./DeviceInfoSection";
import { useChartConfig } from "./useChartConfig";
import { useChartData } from "./useChartData";
import { useTooltip } from "./useTooltip";

interface ViewAnalyticsProps {
  pageDuration: PageDuration[] | undefined | null;
  pageDurationLoading: boolean;
  pageDurationError: unknown;
  userAgent: UserAgent | undefined | null;
  userAgentError: unknown;
  userAgentLoading?: boolean | undefined;
  linkClicks?: LinkClick[] | null | undefined;
  linkClicksLoading?: boolean | undefined;
  linkClicksError?: unknown;
  documentPageCount: number | null;
  versionNumber: number | null;
  versionPageCount: number | null;
  documentContentType?: string | null | undefined;
  documentType?: string | null | undefined;
  sheetNames?: string[] | null | undefined;
  isDownloadOnly?: boolean | undefined;
  organizationSlug?: string | null | undefined;
  documentId?: string | null | undefined;
}

export function ViewAnalytics({
  pageDuration,
  pageDurationLoading,
  pageDurationError,
  userAgent,
  userAgentError,
  userAgentLoading = false,
  linkClicks,
  linkClicksLoading = false,
  linkClicksError,
  documentPageCount,
  versionNumber: propVersionNumber,
  versionPageCount,
  documentContentType,
  documentType,
  sheetNames,
  isDownloadOnly = false,
  organizationSlug,
  documentId,
}: ViewAnalyticsProps) {
  const documentTypeFlags = useMemo(
    () => getDocumentTypeFlags(documentType, documentContentType),
    [documentType, documentContentType],
  );

  const linkClicksErr = toErrorOrNull(linkClicksError);
  const showLinkClicksSection =
    linkClicksLoading || (linkClicks?.length ?? 0) > 0 || linkClicksErr != null;

  if (isDownloadOnly) {
    return (
      <div className="space-y-3">
        <DeviceInfoSection
          organizationSlug={organizationSlug}
          userAgent={userAgent}
          userAgentError={userAgentError}
          loading={userAgentLoading}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {documentTypeFlags.isLink ? null : (
        <ViewDurationChart
          pageDuration={pageDuration}
          pageDurationLoading={pageDurationLoading}
          pageDurationError={pageDurationError}
          documentPageCount={documentPageCount}
          versionNumber={propVersionNumber}
          versionPageCount={versionPageCount}
          documentContentType={documentContentType}
          documentType={documentType}
          sheetNames={sheetNames}
          organizationSlug={organizationSlug}
          documentId={documentId}
          documentTypeFlags={documentTypeFlags}
        />
      )}

      <DeviceInfoSection
        organizationSlug={organizationSlug}
        userAgent={userAgent}
        userAgentError={userAgentError}
        loading={userAgentLoading}
      />

      {showLinkClicksSection ? (
        <RedirectInfo
          linkClicks={linkClicks}
          error={linkClicksErr}
          loading={linkClicksLoading}
          documentType={documentType}
          documentContentType={documentContentType}
          sheetNames={sheetNames}
        />
      ) : null}
    </div>
  );
}

/** Chart hooks live here so click-only and download-only visits never run them. */
function ViewDurationChart({
  pageDuration,
  pageDurationLoading,
  pageDurationError,
  documentPageCount,
  versionNumber,
  versionPageCount,
  documentContentType,
  documentType,
  sheetNames,
  organizationSlug,
  documentId,
  documentTypeFlags,
}: {
  pageDuration: PageDuration[] | undefined | null;
  pageDurationLoading: boolean;
  pageDurationError: unknown;
  documentPageCount: number | null;
  versionNumber: number | null;
  versionPageCount: number | null;
  documentContentType?: string | null | undefined;
  documentType?: string | null | undefined;
  sheetNames?: string[] | null | undefined;
  organizationSlug?: string | null | undefined;
  documentId?: string | null | undefined;
  documentTypeFlags: DocumentTypeFlags;
}) {
  const resolvedVersion = useMemo(
    () => getVersionNumber(versionNumber, pageDuration) ?? null,
    [versionNumber, pageDuration],
  );

  const chartMessages = useAnalyticsChartMessages();
  const xAxisLabel = useMemo(
    () =>
      chartMessages.getXAxisLabel(
        documentTypeFlags,
        documentContentType,
        sheetNames,
      ),
    [chartMessages, documentTypeFlags, documentContentType, sheetNames],
  );

  const chartRows = useChartData({
    pageDuration,
    pageDurationLoading,
    documentPageCount,
    versionPageCount,
    versionNumber: resolvedVersion,
    documentTypeFlags,
    documentContentType,
    documentType,
    sheetNames,
  });

  const chartConfig = useChartConfig(chartRows);

  const tooltipFormatter = useTooltip({
    chartRows,
    documentTypeFlags,
    organizationSlug,
    documentId,
  });

  return (
    <ChartSection
      pageDurationError={pageDurationError}
      pageDurationLoading={pageDurationLoading}
      chartRows={chartRows}
      chartConfig={chartConfig}
      tooltipFormatter={tooltipFormatter}
      xAxisLabel={xAxisLabel}
    />
  );
}
