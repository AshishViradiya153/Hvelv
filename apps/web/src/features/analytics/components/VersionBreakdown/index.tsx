"use client";

import { cn } from "@hvelv/ui/lib/utils";

import { TimeRangeFilter } from "@/components/common/TimeRangeFilter";
import {
  DEFAULT_SECTION_RANGE,
  resolveInheritedRange,
  useLocalTimeRange,
} from "@/features/analytics/hooks/useLocalTimeRange";
import {
  useVersionBreakdown,
  type VersionBreakdownScope,
} from "@/features/analytics/hooks/useVersionBreakdown";

import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";
import { Devices } from "./Devices";

type VersionBreakdownProps = VersionBreakdownScope & {
  className?: string | undefined;
  externalError?: Error | null | undefined;
};

export function VersionBreakdown({
  organizationSlug,
  organizationId,
  documentId,
  versionNumber = null,
  versionNumbers,
  since,
  until,
  excludeInternal = false,
  viewerEmails,
  verifiedOnly,
  dataroomId,
  groupId,
  enabled = true,
  externalError,
  className,
}: VersionBreakdownProps) {
  const messages = useAnalyticsChartMessages();
  const {
    timeRange,
    dateRange,
    since: localSince,
    until: localUntil,
    timeZone,
    setTimeRangeFilter,
  } = useLocalTimeRange();
  const {
    since: effectiveSince,
    until: effectiveUntil,
    inherited,
  } = resolveInheritedRange(
    { since, until },
    { since: localSince, until: localUntil },
  );

  const {
    breakdown,
    isPending: hookIsPending,
    isFetching,
    error,
  } = useVersionBreakdown({
    organizationSlug,
    organizationId,
    documentId,
    versionNumber,
    versionNumbers,
    since: effectiveSince,
    until: effectiveUntil,
    excludeInternal,
    viewerEmails,
    verifiedOnly,
    dataroomId,
    groupId,
    enabled,
  });
  // Disabled by a resolving gate (versions/filter) reads as loading, not
  // as a zero-filled breakdown.
  const isPending = (hookIsPending || !enabled) && !externalError;

  return (
    <section
      aria-label={messages.devicesOsBrowsers}
      className={cn("min-w-0", className)}
    >
      <div className="border-border overflow-hidden rounded-md border">
        <div className="bg-border grid gap-px">
          <div className="bg-background flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <h3 className="text-foreground leading-none font-semibold">
              {messages.devicesOsBrowsers}
            </h3>
            {!inherited && (
              <TimeRangeFilter
                timeZone={timeZone}
                value={timeRange}
                dateRange={dateRange}
                onChange={setTimeRangeFilter}
                clearPreset={DEFAULT_SECTION_RANGE}
              />
            )}
          </div>

          <Devices
            breakdown={breakdown}
            isPending={isPending}
            isFetching={isFetching}
            error={error ?? externalError ?? null}
          />
        </div>
      </div>
    </section>
  );
}
