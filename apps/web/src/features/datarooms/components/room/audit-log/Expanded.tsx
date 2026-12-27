"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";

import {
  GatedDeviceOSLocation,
  isRoomViewedAction,
  useViewerAuditLogs,
  viewedDeviceFromLog,
} from "@/features/analytics";
import type { TimeRangeOption } from "@/lib/utils/dateRange";

import { AuditLogsTable } from "./AuditLogsTable";

interface ExpandedProps {
  viewId: string;
  dataroomId: string;
  organizationSlug: string;
  timeRange: TimeRangeOption;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
}

export function Expanded({
  viewId,
  dataroomId,
  organizationSlug,
  timeRange,
  startDate,
  endDate,
}: ExpandedProps) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const {
    data: result,
    isLoading,
    error,
    retry,
  } = useViewerAuditLogs({
    viewId,
    dataroomId,
    organizationSlug,
    timeRange,
    customStart: timeRange === "custom" ? startDate : undefined,
    customEnd: timeRange === "custom" ? endDate : undefined,
  });
  const auditLogs = useMemo(() => result?.data ?? [], [result?.data]);

  const roomView = useMemo(
    () => auditLogs.find((log) => isRoomViewedAction(log.action)),
    [auditLogs],
  );

  const device = useMemo(
    () => (roomView ? viewedDeviceFromLog(roomView, tr) : null),
    [roomView, tr],
  );

  const tailLogs = useMemo(() => {
    if (!roomView) return auditLogs;
    return auditLogs.filter((log) => log.id !== roomView.id);
  }, [auditLogs, roomView]);

  return (
    <div className="space-y-4">
      {device && (
        <div className="border-border border-b pb-4">
          <GatedDeviceOSLocation
            organizationSlug={organizationSlug}
            userAgent={device}
          />
        </div>
      )}

      {!error && result?.truncated ? (
        <p className="text-muted-foreground text-sm" role="status">
          {t`Showing the newest events only — this session has more. Narrow the date range to see the full history.`}
        </p>
      ) : null}

      {error ? (
        <div className="flex flex-col items-start gap-2 p-4">
          <span className="text-muted-foreground text-sm">
            {t`Failed to load the audit log`}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8"
            text={t`Retry`}
            onClick={retry}
          />
        </div>
      ) : isLoading || tailLogs.length > 0 ? (
        <AuditLogsTable
          auditLogs={tailLogs}
          pageCount={1}
          hideDateHeaders={true}
          hidePagination={true}
          hideToolbar={true}
          isLoading={isLoading}
        />
      ) : (
        <p className="text-muted-foreground p-4 text-sm">
          {t`No further events in this session.`}
        </p>
      )}
    </div>
  );
}
