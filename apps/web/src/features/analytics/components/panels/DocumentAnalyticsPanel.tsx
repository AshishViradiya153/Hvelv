"use client";

import { Suspense, useCallback, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";

import { TableActiveFiltersBar } from "@/components/common/TableActiveFiltersBar";
import { useVersionSelection } from "@/features/analytics/components/versions/useVersionSelection";
import { useAnalyticsDataroomFilter } from "@/features/analytics/hooks/useAnalyticsDataroomFilter";
import { useChartFilter } from "@/features/analytics/hooks/useChartFilter";
import { useFilterItems } from "@/features/analytics/hooks/useFilterItems";
import { useViewerFilter } from "@/features/analytics/hooks/useViewerFilter";
import { getDocumentTypeFlags } from "@/features/analytics/shared/utils/analytics.ts";
import {
  useDateFilter,
  useDateFilterTimestamps,
  useVerifiedFilter,
  useVerifiedFilterKey,
} from "@/features/content";
import type { DocVersion } from "@/features/content/server";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { createActiveFilterChip } from "@/lib/filters/activeFilterItems";
import type { OrgScope } from "@/lib/query/orgScope";

// Charting and table code is only needed once the analytics tab is opened.
// Keeping it out of the first-load bundle keeps document pages small.
const AvgPageDurationChart = dynamic(
  () =>
    import("@/features/analytics/components/AvgPageDurationChart").then(
      (module) => module.AvgPageDurationChart,
    ),
  { ssr: false },
);
const DownloadsOverTimeChart = dynamic(
  () =>
    import("@/features/analytics/components/insights/DownloadsOverTimeChart").then(
      (module) => module.DownloadsOverTimeChart,
    ),
  { ssr: false },
);
const ViewsOverTimeChart = dynamic(
  () =>
    import("@/features/analytics/components/insights/ViewsOverTimeChart").then(
      (module) => module.ViewsOverTimeChart,
    ),
  { ssr: false },
);
const PlaybackDropoffChart = dynamic(
  () =>
    import("@/features/analytics/components/PlaybackDropoffChart").then(
      (module) => module.PlaybackDropoffChart,
    ),
  { ssr: false },
);
const LinkClickAnalyticsPanel = dynamic(
  () =>
    import("./LinkClickAnalyticsPanel").then(
      (module) => module.LinkClickAnalyticsPanel,
    ),
  { ssr: false },
);
const MostEngagedViewersTable = dynamic(
  () =>
    import("./MostEngagedViewersTable").then(
      (module) => module.MostEngagedViewersTable,
    ),
  { ssr: false },
);

type DocumentAnalyticsPanelProps = OrgScope & {
  documentId: string;
  documentType: string | null;
  documentContentType: string | null;
  documentPageCount?: number | null | undefined;
  linkId?: string | null | undefined;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
  versions: DocVersion[];
};

export function DocumentAnalyticsPanel({
  organizationSlug,
  organizationId,
  documentId,
  documentType,
  documentContentType,
  documentPageCount,
  linkId,
  dataroomId,
  groupId,
  versions,
}: DocumentAnalyticsPanelProps) {
  const { t } = useLingui();
  const [excludeInternal, setExcludeInternal] = useState(false);
  const analyticsDateFilter = useDateFilter("documentAnalytics");
  const verifiedFilter = useVerifiedFilter("documentAnalytics");
  const { items: baseFilterItems, clearAll: clearBaseFilters } = useFilterItems(
    analyticsDateFilter,
    verifiedFilter,
  );
  const insightsKeys = QUERY_KEYS.documentInsights;
  const insightsDateFilter = useDateFilter({
    keys: { from: insightsKeys.createdFrom, to: insightsKeys.createdTo },
  });
  const insightsVerifiedFilter = useVerifiedFilterKey(
    insightsKeys.verifiedOnly,
  );
  const insightsViewerFilter = useViewerFilter(insightsKeys.viewerEmails);
  const insightsDataroomFilter = useAnalyticsDataroomFilter({
    organizationSlug,
    organizationId,
    documentId,
    dataroomId,
    paramKey: insightsKeys.roomId,
  });

  const dataroomFilter = useAnalyticsDataroomFilter({
    organizationSlug,
    organizationId,
    documentId,
    dataroomId,
  });
  const {
    enabled: dataroomEnabled,
    selectedRoom,
    set: setDataroom,
  } = dataroomFilter;
  const effectiveDataroomId = dataroomFilter.scopeDataroomId;
  const insightsDataroomId =
    insightsDataroomFilter.scopeDataroomId ?? effectiveDataroomId;

  // Without a room the server strips "verified"; keep chip and query in sync so no inactive filter shows.
  const effectiveVerifiedFilter = insightsDataroomId
    ? insightsVerifiedFilter
    : undefined;

  const { items: insightsFilterItems, clearAll: clearInsightsFilters } =
    useFilterItems(
      insightsDateFilter,
      effectiveVerifiedFilter,
      insightsViewerFilter,
    );

  const filterItems = useMemo(() => {
    const upperItems =
      dataroomEnabled && selectedRoom
        ? [
            ...baseFilterItems,
            createActiveFilterChip(
              "analytics-room",
              selectedRoom.name,
              () => setDataroom(null),
              { removeTooltip: t`Remove data room filter` },
            ),
          ]
        : baseFilterItems;
    const insightsRoom = insightsDataroomFilter.enabled
      ? insightsDataroomFilter.selectedRoom
      : undefined;
    const items = insightsRoom
      ? [
          ...upperItems,
          ...insightsFilterItems,
          createActiveFilterChip(
            "analytics-insights-room",
            insightsRoom.name,
            () => {
              insightsDataroomFilter.set(null);
              // Verified only applies inside a room; drop it with the last room.
              if (!effectiveDataroomId) insightsVerifiedFilter.clear();
            },
            { removeTooltip: t`Remove data room filter` },
          ),
        ]
      : [...upperItems, ...insightsFilterItems];
    return excludeInternal
      ? [
          ...items,
          createActiveFilterChip(
            "analytics-exclude-internal",
            t`Exclude internal visitors`,
            () => setExcludeInternal(false),
            { removeTooltip: t`Include internal visitors` },
          ),
        ]
      : items;
  }, [
    baseFilterItems,
    dataroomEnabled,
    effectiveDataroomId,
    excludeInternal,
    insightsDataroomFilter,
    insightsFilterItems,
    insightsVerifiedFilter,
    selectedRoom,
    setDataroom,
    t,
  ]);

  const clearAll = useCallback(() => {
    clearBaseFilters();
    clearInsightsFilters();
    insightsVerifiedFilter.clear();
    setDataroom(null);
    insightsDataroomFilter.set(null);
    setExcludeInternal(false);
  }, [
    clearBaseFilters,
    clearInsightsFilters,
    insightsDataroomFilter,
    insightsVerifiedFilter,
    setDataroom,
  ]);

  const { isAudioOrVideo, isLink } = useMemo(
    () => getDocumentTypeFlags(documentType, documentContentType),
    [documentType, documentContentType],
  );

  const primaryVersion = useMemo(
    () => versions.find((version) => version.isPrimary) ?? versions[0],
    [versions],
  );
  const versionSelection = useVersionSelection(versions);
  const { since: analyticsSince, until: analyticsUntil } =
    useDateFilterTimestamps("documentAnalytics");
  const engagedViewersFilter = useChartFilter({
    organizationSlug,
    organizationId,
    documentId,
    since: analyticsSince,
    until: analyticsUntil,
    excludeInternal,
    dataroomId: effectiveDataroomId,
    groupId,
  });
  const timelineSlot = (
    <div className="space-y-6">
      <Suspense fallback={null}>
        <ViewsOverTimeChart
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          documentId={documentId}
          versions={versions}
          dataroomId={insightsDataroomId}
          dataroom={linkId ? undefined : insightsDataroomFilter}
          groupId={groupId}
          dateFilter={insightsDateFilter}
          verified={effectiveVerifiedFilter}
          viewer={insightsViewerFilter}
          excludeInternal={excludeInternal}
          onExcludeInternalChange={setExcludeInternal}
          versionSelection={versionSelection}
        />
      </Suspense>
      <Suspense fallback={null}>
        <DownloadsOverTimeChart
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          documentId={documentId}
          versionSelection={versionSelection}
          dataroomId={insightsDataroomId}
          groupId={groupId}
          linkId={linkId ?? undefined}
          dataroom={linkId ? undefined : insightsDataroomFilter}
          dateFilter={insightsDateFilter}
          verified={effectiveVerifiedFilter}
          viewer={insightsViewerFilter}
          excludeInternal={excludeInternal}
        />
      </Suspense>
    </div>
  );

  if (isLink) {
    return (
      <>
        <Suspense fallback={null}>
          <LinkClickAnalyticsPanel
            organizationSlug={organizationSlug}
            organizationId={organizationId}
            documentId={documentId}
            linkId={linkId ?? undefined}
            dataroomId={effectiveDataroomId}
            dataroom={dataroomFilter}
            groupId={groupId}
            dateFilter={analyticsDateFilter}
          />
        </Suspense>
        <TableActiveFiltersBar
          items={filterItems}
          onClearAll={clearAll}
          filtersTooltip={t`Active analytics filters`}
        />
      </>
    );
  }

  return (
    <>
      <div className="space-y-6">
        {isAudioOrVideo ? (
          <PlaybackDropoffChart
            organizationSlug={organizationSlug}
            organizationId={organizationId}
            documentId={documentId}
            versions={versions}
            documentLength={primaryVersion?.length ?? null}
            dataroomId={effectiveDataroomId}
            dataroom={dataroomFilter}
            groupId={groupId}
            dateFilter={analyticsDateFilter}
            excludeInternal={excludeInternal}
            onExcludeInternalChange={setExcludeInternal}
            versionSelection={versionSelection}
            timelineSlot={timelineSlot}
          />
        ) : (
          <AvgPageDurationChart
            organizationSlug={organizationSlug}
            organizationId={organizationId}
            documentId={documentId}
            versions={versions}
            documentPageCount={
              documentPageCount ?? primaryVersion?.pageCount ?? null
            }
            documentContentType={documentContentType}
            documentType={documentType}
            dataroomId={effectiveDataroomId}
            dataroom={dataroomFilter}
            groupId={groupId}
            dateFilter={analyticsDateFilter}
            excludeInternal={excludeInternal}
            onExcludeInternalChange={setExcludeInternal}
            versionSelection={versionSelection}
            timelineSlot={timelineSlot}
          />
        )}
        <MostEngagedViewersTable
          organizationSlug={organizationSlug}
          organizationId={organizationId}
          documentId={documentId}
          versionNumbers={versionSelection.effectiveVersionNumbers}
          since={analyticsSince}
          until={analyticsUntil}
          excludeInternal={excludeInternal}
          viewerEmails={engagedViewersFilter.viewerEmails}
          verifiedOnly={engagedViewersFilter.verifiedOnly}
          dataroomId={effectiveDataroomId}
          groupId={groupId}
          linkId={linkId ?? undefined}
        />
      </div>
      <TableActiveFiltersBar
        items={filterItems}
        onClearAll={clearAll}
        filtersTooltip={t`Active analytics filters`}
      />
    </>
  );
}
