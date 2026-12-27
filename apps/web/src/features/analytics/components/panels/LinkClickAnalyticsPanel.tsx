"use client";

import { useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { InfoIcon } from "@hvelv/ui/components/infoIcon";

import {
  CoreMetrics as CoreMetricsPanel,
  type CoreMetric,
} from "@/components/metrics/CoreMetrics";
import useLinkClickMetrics from "@/features/analytics/hooks/query/overview/useLinkClickMetrics";
import type { AnalyticsDataroomFilter } from "@/features/analytics/hooks/useAnalyticsDataroomFilter";
import { useChartFilter } from "@/features/analytics/hooks/useChartFilter";
import {
  useDateFilterTimestamps,
  type DateFilterController,
} from "@/features/content";
import { requestErrorMessage } from "@/lib/api/clientErrors";
import type { OrgScope } from "@/lib/query/orgScope";

import { EmptyState } from "../EmptyState";
import { AnalyticsFilter } from "./AnalyticsFilter";

type ClickAnalyticsProps = OrgScope & {
  documentId: string;
  linkId?: string | null | undefined;
  dataroomId?: string | undefined;
  dataroom?: AnalyticsDataroomFilter | undefined;
  groupId?: string | undefined;
  /** Fixed window, e.g. the room analytics range; hides the local date filter. */
  since?: number | undefined;
  until?: number | undefined;
  dateFilter?: DateFilterController | undefined;
  className?: string | undefined;
};

/** Link documents are click-only, so this panel has no duration chart. */
export function LinkClickAnalyticsPanel({
  organizationSlug,
  organizationId,
  documentId,
  linkId,
  dataroomId,
  dataroom,
  groupId,
  since,
  until,
  dateFilter,
  className,
}: ClickAnalyticsProps) {
  const { t } = useLingui();
  const [excludeInternal, setExcludeInternal] = useState(false);

  const urlDatePeriod = useDateFilterTimestamps("documentAnalytics");
  const effectiveSince = since ?? urlDatePeriod.since;
  const effectiveUntil = until ?? urlDatePeriod.until;
  const showAnalyticsDateFilter = since === undefined && until === undefined;

  const { viewerEmails, verifiedOnly } = useChartFilter({
    organizationSlug,
    organizationId,
    documentId,
    since: effectiveSince,
    until: effectiveUntil,
    excludeInternal,
    dataroomId,
    groupId,
  });

  const { metrics, isPending, error } = useLinkClickMetrics({
    organizationSlug,
    organizationId,
    documentId,
    linkId,
    since: effectiveSince,
    until: effectiveUntil,
    excludeInternal,
    viewerEmails,
    verifiedOnly,
    dataroomId,
    groupId,
  });

  const coreMetrics = useMemo<CoreMetric[]>(
    () => [
      {
        kind: "views",
        label: t`Link clicks`,
        value: metrics.totalClicks.toLocaleString(),
        tooltip: t`External link opens in the selected time period.`,
      },
      {
        kind: "visitors",
        label: t`Unique visitors`,
        value: metrics.uniqueVisitors.toLocaleString(),
        tooltip: t`Distinct visitors who opened the link in the selected time period.`,
      },
    ],
    [metrics.totalClicks, metrics.uniqueVisitors, t],
  );

  return (
    <section className={className}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className="text-foreground leading-none font-semibold">
            {t`Link activity`}
          </h3>
          <InfoIcon
            content={t`Link documents track external link opens only. Time on page, completion, and page charts are not measured.`}
            size={14}
            className="text-muted-foreground shrink-0"
          />
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <AnalyticsFilter
            organizationSlug={organizationSlug}
            organizationId={organizationId}
            documentId={documentId}
            excludeInternal={excludeInternal}
            onExcludeInternalChange={setExcludeInternal}
            showRangeFilters={showAnalyticsDateFilter}
            dataroomId={dataroomId}
            dataroom={dataroom}
            groupId={groupId}
            dateFilter={dateFilter}
          />
        </div>
      </div>

      {error ? (
        <EmptyState
          message={requestErrorMessage(error, t`Error loading data`)}
        />
      ) : (
        <CoreMetricsPanel
          metrics={coreMetrics}
          isLoading={isPending}
          heading={null}
          gridClassName="lg:grid-cols-2"
        />
      )}
    </section>
  );
}
