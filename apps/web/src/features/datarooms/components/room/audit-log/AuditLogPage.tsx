/* @license Enterprise */

"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { useLingui } from "@lingui/react/macro";
import { useQueryState } from "nuqs";

import { flushNuqsUpdates } from "@hvelv/shared/lib/nuqs";
import { Button } from "@hvelv/ui/components/button";
import { type DateRange } from "@hvelv/ui/components/calendar";
import { Eye, FileText } from "@hvelv/ui/components/icons";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@hvelv/ui/components/tabs";

import { DataTableErrorBanner } from "@/components/common/dataTableStatus";
import { TimeRangeFilter } from "@/components/common/TimeRangeFilter";
import {
  ANALYTICS_DEFAULT_PER_PAGE,
  useAuditLog,
  useTimeRange,
} from "@/features/analytics";
import { PowerIcon, useAdvancedGate } from "@/features/billing";
import {
  useInvalidCursorRecovery,
  useResetPageBeyondCount,
  useResetPageOnFilter,
  useServedPage,
  useTableCursor,
  useVerifiedChips,
  useVerifiedFilterKey,
} from "@/features/content";
import { useOrgSubscription } from "@/features/organization";
import { useSearchQueryString } from "@/hooks/layout/useRouteConfig";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { useTableMultiFilter } from "@/hooks/query/useTableUrlState";
import {
  AUDIT_LOG_CURSOR_KEY,
  AUDIT_LOG_VERIFIED,
  AUDIT_VIEWER_VERIFIED,
} from "@/lib/constants/tableQueryKeys";
import {
  auditLogPageParser,
  auditLogPerPageParser,
  auditLogTabParser,
} from "@/lib/localization/nuqs";
import type { TimeRangeOption } from "@/lib/utils/dateRange";
import { resolveGroupId } from "@/lib/utils/routes/dataroomRoutes";

import { AuditLogsTable } from "./AuditLogsTable";
import { AuditViewersTable } from "./AuditViewersTable";

interface AuditLogPageProps {
  dataroomId: string;
  organizationSlug: string;
  defaultTab?: "viewer" | "all" | undefined;
}

function useGroupId(): string | undefined {
  const pathname = usePathname();
  const search = useSearchQueryString();

  return useMemo(() => {
    const groupId = new URLSearchParams(search).get("groupId");
    return resolveGroupId(pathname, groupId);
  }, [pathname, search]);
}

export function AuditLogPage({
  dataroomId,
  organizationSlug,
  defaultTab = "viewer",
}: AuditLogPageProps) {
  const { t } = useLingui();
  const timeZone = useResolvedTimezone();
  const groupId = useGroupId();
  const fullAuditGate = useAdvancedGate(organizationSlug, "fullAuditLogs");
  // The shared gate fails open when billing is unreachable (server still
  // 403s); locally treat an unknown plan as locked so the tab never
  // presents a broken full log.
  const { error: subscriptionError } = useOrgSubscription({
    organizationSlug,
    enabled: Boolean(organizationSlug),
  });
  const gateUnavailable = Boolean(subscriptionError);
  const effectiveLocked = fullAuditGate.locked || gateUnavailable;
  const gateReady = fullAuditGate.dataReady && !gateUnavailable;
  const [tabParam, setTab] = useQueryState("tab", auditLogTabParser);
  const [page, setPage] = useQueryState("page", auditLogPageParser);
  const [perPage] = useQueryState("perPage", auditLogPerPageParser);
  const { timeRange, dateRange, setTimeRangeFilter } = useTimeRange();

  const requestedTab = tabParam ?? defaultTab;
  const tab =
    requestedTab === "all" && (!gateReady || effectiveLocked)
      ? "viewer"
      : requestedTab;
  const rangeStart = dateRange.from;
  const rangeEnd = dateRange.to;
  const currentPage = typeof page === "number" && page > 0 ? page : 1;
  const pageSize =
    typeof perPage === "number" && perPage > 0
      ? perPage
      : ANALYTICS_DEFAULT_PER_PAGE;

  // Deep-linked locked "all": land on Viewer, but say why — capture intent
  // here (render-adjust) before the effect below rewrites the tab param.
  const [lockedNoticeSeen, setLockedNoticeSeen] = useState(false);
  const [noticeDismissed, setNoticeDismissed] = useState(false);
  const deepLinkedLocked =
    tabParam === "all" && fullAuditGate.dataReady && effectiveLocked;
  if (deepLinkedLocked && !lockedNoticeSeen) {
    setLockedNoticeSeen(true);
  }
  const showLockedNotice =
    lockedNoticeSeen && !noticeDismissed && effectiveLocked;

  useEffect(() => {
    if (!gateReady || !effectiveLocked) return;
    if (tabParam !== "all") return;
    void setTab("viewer");
  }, [gateReady, effectiveLocked, setTab, tabParam]);

  const auditLogsVerified = useVerifiedFilterKey(AUDIT_LOG_VERIFIED, "page");
  const auditLogsVerifiedChips = useVerifiedChips(auditLogsVerified);
  const auditViewersVerified = useVerifiedFilterKey(
    AUDIT_VIEWER_VERIFIED,
    "page",
  );
  const auditViewerLabels = useTableMultiFilter("viewer");
  const auditTargetLabels = useTableMultiFilter("target");
  const auditTargetIds = useTableMultiFilter("auditTarget");
  const auditActors = useTableMultiFilter("actor");
  const auditActions = useTableMultiFilter("action");

  const paginationFilterKey = useMemo(
    () =>
      [
        dataroomId,
        tab,
        timeRange,
        rangeStart?.toISOString() ?? "",
        rangeEnd?.toISOString() ?? "",
        groupId ?? "",
        auditViewerLabels?.join("\0") ?? "",
        auditTargetLabels?.join("\0") ?? "",
        auditTargetIds?.join("\0") ?? "",
        auditActors?.join("\0") ?? "",
        auditActions?.join("\0") ?? "",
        tab === "viewer"
          ? auditViewersVerified.isActive
            ? "1"
            : "0"
          : auditLogsVerified.isActive
            ? "1"
            : "0",
        String(pageSize),
      ].join("|"),
    [
      dataroomId,
      tab,
      timeRange,
      rangeStart,
      rangeEnd,
      groupId,
      auditViewerLabels,
      auditTargetLabels,
      auditTargetIds,
      auditActors,
      auditActions,
      auditViewersVerified.isActive,
      auditLogsVerified.isActive,
      pageSize,
    ],
  );

  const { cursorForPage, rememberNextPage, clearCursors } = useTableCursor({
    cursorKey: AUDIT_LOG_CURSOR_KEY,
    page: currentPage,
    scopeKey: paginationFilterKey,
  });

  useResetPageOnFilter(paginationFilterKey, currentPage, setPage, clearCursors);

  const {
    logs,
    viewers,
    error,
    isPending: auditIsPending,
    isPlaceholderData: auditIsPlaceholder,
    isFetching: auditIsFetching,
    refetch: refetchAudit,
  } = useAuditLog({
    dataroomId,
    organizationSlug,
    tab,
    page: currentPage,
    perPage: pageSize,
    timeRange,
    customStart: timeRange === "custom" ? rangeStart : undefined,
    customEnd: timeRange === "custom" ? rangeEnd : undefined,
    groupId,
    verifiedOnly: tab === "viewer" ? auditViewersVerified.isActive : undefined,
    allVerifiedOnly: tab === "all" ? auditLogsVerified.isActive : undefined,
    viewerFilters: auditViewerLabels,
    targets: auditTargetLabels,
    actors: auditActors,
    actions: auditActions,
    auditTargets: auditTargetIds,
    cursor: cursorForPage(currentPage),
    onLogsNextCursor: rememberNextPage,
    onViewersNextCursor: rememberNextPage,
  });

  // The page the server served, not the one that was asked for: the offset
  // window is shared, so a page past it does not exist.
  useInvalidCursorRecovery(error, clearCursors, setPage);
  void useServedPage(
    tab === "all" ? logs?.servedPage : viewers?.servedPage,
    currentPage,
    setPage,
    auditIsPlaceholder,
  );
  // Deep/shrunk pages past the count: land on the last real page instead of
  // an empty body with a display-clamped pager.
  useResetPageBeyondCount(
    currentPage,
    (tab === "all" ? logs?.pageCount : viewers?.pageCount) ?? currentPage,
    setPage,
    clearCursors,
    { enabled: !auditIsPending && !auditIsPlaceholder },
  );

  const auditLogs = logs?.data ?? [];
  const pageCount = logs?.pageCount ?? 1;
  const total = logs?.total ?? 0;
  const viewersTotal = viewers?.total ?? 0;
  const handleTabChange = (value: string) => {
    setNoticeDismissed(true);
    if (value === "all") {
      fullAuditGate.guard(() => {
        flushNuqsUpdates(clearCursors(), setTab("all"), setPage(1));
      });
      return;
    }
    flushNuqsUpdates(
      clearCursors(),
      setTab(value === "all" ? "all" : "viewer"),
      setPage(1),
    );
  };

  const handleTimeRangeChange = (
    preset: TimeRangeOption,
    range?: DateRange,
  ) => {
    setTimeRangeFilter(preset, range);
    flushNuqsUpdates(clearCursors(), setPage(1));
  };

  return (
    <Tabs value={tab} onValueChange={handleTabChange} className="w-full">
      <div className="flex items-center justify-between gap-4">
        <TabsList>
          <TabsTrigger value="viewer">
            <Eye className="h-4 w-4" />
            <span>{t`Viewer`}</span>
            {tab === "viewer" && (
              <span className="text-muted-foreground ml-1 text-xs">
                ({viewersTotal})
              </span>
            )}
            <span
              role="presentation"
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              className="flex items-center justify-center"
            >
              <InfoIcon
                as="span"
                content={t`View a list of all viewers who have accessed the dataroom, with details about when they visited and what they accessed. Expand a viewer to see their complete audit log.`}
                size={14}
                className="ml-0.5"
              />
            </span>
          </TabsTrigger>
          <TabsTrigger value="all" disabled={!gateReady}>
            {effectiveLocked ? (
              <PowerIcon className="text-primary size-3.5" />
            ) : (
              <FileText className="h-4 w-4" />
            )}
            <span>{t`All`}</span>
            {tab === "all" && (
              <span className="text-muted-foreground ml-1 text-xs">
                ({total})
              </span>
            )}
            <span
              role="presentation"
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              className="flex items-center justify-center"
            >
              <InfoIcon
                as="span"
                content={t`View all audit log entries for the dataroom, including viewer activity, admin changes, and system events, organized by date.`}
                size={14}
                className="ml-0.5"
              />
            </span>
          </TabsTrigger>
        </TabsList>
        <TimeRangeFilter
          timeZone={timeZone}
          value={timeRange}
          dateRange={dateRange}
          onChange={handleTimeRangeChange}
        />
      </div>

      {showLockedNotice && tab === "viewer" ? (
        <div className="mt-4 flex items-center gap-3" role="status">
          <span className="text-muted-foreground text-sm">
            {gateUnavailable
              ? t`We couldn't verify your plan right now — showing viewer activity.`
              : t`The full audit log is available on Advanced.`}
          </span>
          {!gateUnavailable ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              text={t`Upgrade`}
              onClick={() => fullAuditGate.guard(() => {})}
            />
          ) : null}
        </div>
      ) : null}

      <TabsContent value="all" className="mt-6">
        {error ? (
          <DataTableErrorBanner
            error={error}
            hasRows={auditLogs.length > 0}
            fallback={t`Failed to load the audit log`}
            onRetry={() => void refetchAudit()}
          />
        ) : null}
        <AuditLogsTable
          key={paginationFilterKey}
          auditLogs={auditLogs}
          pageCount={pageCount}
          total={total}
          actionFilters={auditActions}
          perPage={pageSize}
          hidePagination={false}
          dateRange={dateRange}
          verifiedFilter={auditLogsVerified}
          verifiedChips={auditLogsVerifiedChips}
          actionOptions={logs?.actionOptions ?? []}
          actorFilters={auditActors}
          targetFilters={auditTargetIds}
          groupId={groupId}
          isLoading={auditIsPending}
          isFetching={auditIsFetching}
          error={error}
        />
      </TabsContent>

      <TabsContent value="viewer" className="mt-6">
        {error ? (
          <DataTableErrorBanner
            error={error}
            hasRows={(viewers?.data.length ?? 0) > 0}
            fallback={t`Failed to load the audit log`}
            onRetry={() => void refetchAudit()}
          />
        ) : null}
        <AuditViewersTable
          key={paginationFilterKey}
          viewers={viewers?.data ?? []}
          pageCount={viewers?.pageCount ?? 1}
          total={viewers?.total ?? 0}
          selectedViewers={auditViewerLabels}
          selectedTargets={auditTargetLabels}
          dataroomId={dataroomId}
          organizationSlug={organizationSlug}
          groupId={groupId}
          verifiedFilter={auditViewersVerified}
          isLoading={auditIsPending}
          isFetching={auditIsFetching}
          error={error}
        />
      </TabsContent>

      {fullAuditGate.LimitDialog}
    </Tabs>
  );
}
