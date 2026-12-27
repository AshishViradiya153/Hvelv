"use client";

import { useMemo } from "react";

import { type DateRange } from "@hvelv/ui/components/calendar";

import { TimeRangeFilter } from "@/components/common/TimeRangeFilter";
import {
  ANALYTICS_DEFAULT_PER_PAGE,
  ANALYTICS_MAX_PER_PAGE,
  useAuditViewers,
  useTimeRange,
} from "@/features/analytics";
import { resetTablePagination, useVerifiedFilterKey } from "@/features/content";
import { useOrgIdentity } from "@/features/organization";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import {
  useTableMultiFilter,
  useTablePageState,
  useTablePerPageState,
} from "@/hooks/query/useTableUrlState";
import { AUDIT_VIEWER_VERIFIED } from "@/lib/constants/tableQueryKeys";
import type { TimeRangeOption } from "@/lib/utils/dateRange";

import { ViewersTab } from "./ViewersTab";

interface ViewersTabWrapperProps {
  groupId: string;
  dataRoomId: string;
  organizationSlug: string;
}

export function ViewersTabWrapper({
  groupId,
  dataRoomId,
  organizationSlug,
}: ViewersTabWrapperProps) {
  const { organizationId } = useOrgIdentity();
  const timeZone = useResolvedTimezone();
  const { page, setPage } = useTablePageState("page");
  const perPage = useTablePerPageState(
    "perPage",
    ANALYTICS_DEFAULT_PER_PAGE,
    undefined,
    ANALYTICS_MAX_PER_PAGE,
  );
  const viewerFilters = useTableMultiFilter("viewer");
  const targetFilters = useTableMultiFilter("target");
  const verifiedFilter = useVerifiedFilterKey(AUDIT_VIEWER_VERIFIED, "page");
  const { timeRange, dateRange, setTimeRangeFilter } = useTimeRange();

  const filterKey = useMemo(
    () =>
      [
        dateRange.from?.toISOString() ?? "",
        dateRange.to?.toISOString() ?? "",
        viewerFilters?.join("\0") ?? "",
        targetFilters?.join("\0") ?? "",
        verifiedFilter.isActive ? "1" : "",
        String(perPage),
      ].join("|"),
    [
      dateRange.from,
      dateRange.to,
      viewerFilters,
      targetFilters,
      verifiedFilter.isActive,
      perPage,
    ],
  );

  const { data, isPending, isFetching, clearCursors } = useAuditViewers({
    filterKey,
    organizationSlug,
    organizationId,
    dataroomId: dataRoomId,
    groupId,
    page,
    setPage,
    perPage,
    startDate: dateRange.from,
    endDate: dateRange.to,
    viewerFilters,
    targets: targetFilters,
    verifiedOnly: verifiedFilter.isActive,
  });

  const handleTimeRangeChange = (
    preset: TimeRangeOption,
    range?: DateRange,
  ) => {
    setTimeRangeFilter(preset, range);
    resetTablePagination(setPage, clearCursors, page);
  };

  const filterBar = (
    <div className="flex justify-end">
      <TimeRangeFilter
        timeZone={timeZone}
        value={timeRange}
        dateRange={dateRange}
        onChange={handleTimeRangeChange}
      />
    </div>
  );

  return (
    <div className="space-y-4">
      {filterBar}
      <ViewersTab
        dataRoomId={dataRoomId}
        organizationSlug={organizationSlug}
        groupId={groupId}
        viewers={data?.data ?? []}
        pageCount={data?.pageCount ?? 1}
        total={data?.total ?? 0}
        isLoading={isPending && (data?.data ?? []).length === 0}
        isFetching={isFetching}
        selectedViewers={viewerFilters}
        selectedTargets={targetFilters}
        verifiedFilter={verifiedFilter}
      />
    </div>
  );
}
