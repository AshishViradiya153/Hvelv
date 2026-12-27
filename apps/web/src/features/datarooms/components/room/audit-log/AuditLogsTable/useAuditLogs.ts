"use client";

import { useCallback, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import type { TableActiveFilter } from "@hvelv/ui/components/dataTable/activeFilters";

import type { AuditLogEntry } from "@/features/analytics/server";
import {
  useVerifiedChips,
  useVerifiedFilterKey,
  type VerifiedFilter,
} from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { AUDIT_VIEWER_LOG_VERIFIED } from "@/lib/constants/tableQueryKeys";
import { zonedDateKey } from "@/lib/localization/tz";
import { toggleSetValue as toggleValue } from "@/lib/utils/toggleSetValue";

import { actionConfig } from "../Constants";

type AuditLogFilterOptionsList = {
  value: string;
  label: string;
};

export type AuditLogTableRow =
  | { type: "dateHeader"; date: string; id: string }
  | ({ type: "auditLog" } & AuditLogEntry);

interface AuditLogsDataProps {
  auditLogs: AuditLogEntry[];
  hideDateHeaders?: boolean | undefined;
  verifiedFilter?: VerifiedFilter | undefined;
  verifiedChips?: TableActiveFilter[] | undefined;
  actionOptions?: AuditLogFilterOptionsList[] | undefined;
}

export function useAuditLogs({
  auditLogs,
  hideDateHeaders = false,
  verifiedFilter,
  verifiedChips: verifiedChipsProp,
  actionOptions: serverActions,
}: AuditLogsDataProps) {
  const { t } = useLingui();
  const resolvedTimeZone = useResolvedTimezone();

  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [collapsedDates, setCollapsedDates] = useState<Set<string>>(new Set());
  const internalVerified = useVerifiedFilterKey(AUDIT_VIEWER_LOG_VERIFIED);
  // The drill-down (hideDateHeaders, no toolbar of its own) must never be
  // silently filtered by a stray verified URL param meant for another tab.
  const verified: VerifiedFilter =
    hideDateHeaders && !verifiedFilter
      ? {
          isActive: false,
          toggle: internalVerified.toggle,
          clear: internalVerified.clear,
        }
      : (verifiedFilter ?? internalVerified);
  const internalChips = useVerifiedChips(verified);
  const verifiedChips = verifiedChipsProp ?? internalChips;

  // Verified filtering is server-side in every path (All tab param, or
  // inactive in the drill-down) — no client copy to drift from it.
  const grouped = useMemo<AuditLogTableRow[]>(() => {
    if (auditLogs.length === 0) return [];

    if (hideDateHeaders) {
      // Drill-down keeps server order (newest first), matching the All tab
      // chronology instead of silently reversing the session timeline.
      return auditLogs.map((log) => ({
        type: "auditLog" as const,
        ...log,
      }));
    }

    const logsByDate = new Map<string, AuditLogEntry[]>();

    auditLogs.forEach((log) => {
      const dateKey = zonedDateKey(log.timestamp, resolvedTimeZone);

      if (!dateKey) return;

      const existing = logsByDate.get(dateKey);
      if (existing) {
        existing.push(log);
      } else {
        logsByDate.set(dateKey, [log]);
      }
    });

    const sortedDates = Array.from(logsByDate.keys()).toSorted(
      (a, b) => new Date(b).getTime() - new Date(a).getTime(),
    );

    const rows: AuditLogTableRow[] = [];
    sortedDates.forEach((dateKey) => {
      rows.push({
        type: "dateHeader",
        date: dateKey,
        id: `date-header-${dateKey}`,
      });

      if (!collapsedDates.has(dateKey)) {
        const logs = logsByDate.get(dateKey) ?? [];
        logs.forEach((log) => {
          rows.push({
            type: "auditLog",
            ...log,
          });
        });
      }
    });

    return rows;
  }, [auditLogs, collapsedDates, hideDateHeaders, resolvedTimeZone]);

  const actionOptions = useMemo(
    () =>
      (serverActions ?? []).map((option) => ({
        value: option.value,
        label: actionConfig(option.value, t)?.label ?? option.value,
      })),
    [serverActions, t],
  );

  const toggleSetValue = useCallback(
    <T>(setter: React.Dispatch<React.SetStateAction<Set<T>>>, value: T) => {
      setter((prev) => toggleValue(prev, value));
    },
    [],
  );

  const toggleRow = useCallback(
    (logId: string) => {
      toggleSetValue(setExpandedRows, logId);
    },
    [toggleSetValue],
  );

  const toggleDateHeader = useCallback(
    (dateKey: string) => {
      toggleSetValue(setCollapsedDates, dateKey);
    },
    [toggleSetValue],
  );

  const handleExpandedRowsChange = useCallback(
    (newExpandedRows: Set<string>) => {
      setExpandedRows(newExpandedRows);
    },
    [],
  );

  return {
    resolvedTimeZone,
    verified,
    verifiedChips,
    grouped,
    actionOptions,
    expandedRows,
    collapsedDates,
    toggleRow,
    toggleDateHeader,
    handleExpandedRowsChange,
  };
}
