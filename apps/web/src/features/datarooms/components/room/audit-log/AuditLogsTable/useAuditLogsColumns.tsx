"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { ExpandRowCell } from "@/components/common/ExpandRowCell";
import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import {
  displayRoomSessionAction,
  metaBoolean,
  metaString,
  ViewerCell,
} from "@/features/analytics";
import { useUserFormatPrefs } from "@/hooks/preferences/useUserFormatPrefs";

import { AuditLogTargetCell } from "../AuditLogTargetCell";
import { actionConfig, actionContext, canExpand } from "../Constants";
import type { AuditLogTableRow } from "./useAuditLogs";

interface AuditLogsColumnsProps {
  actorOptions: Array<{ value: string; label: string }>;
  actionOptions: Array<{ value: string; label: string }>;
  targetOptions: Array<{ value: string; label: string }>;
  onActorSearch: (query: string) => void;
  onTargetSearch: (query: string) => void;
  expandedRows: Set<string>;
  toggleRow: (logId: string) => void;
  organizationSlug: string;
  dataroomId: string;
}

export function useAuditLogsColumns({
  actorOptions,
  actionOptions,
  targetOptions,
  onActorSearch,
  onTargetSearch,
  expandedRows,
  toggleRow,
  organizationSlug,
  dataroomId,
}: AuditLogsColumnsProps) {
  const { t } = useLingui();
  const { hour12 } = useUserFormatPrefs();

  return useMemo<ColumnDef<AuditLogTableRow>[]>(
    () => [
      {
        id: "expand",
        meta: { align: "center" },
        size: 40,
        minSize: 40,
        maxSize: 40,
        header: () => null,
        cell: ({ row }) => {
          if (row.original.type === "dateHeader") return null;
          const log = row.original;
          const canExpandRow = canExpand(log, t);
          return (
            <ExpandRowCell
              isExpanded={expandedRows.has(log.id)}
              canExpand={canExpandRow}
              onToggle={(e) => {
                e.stopPropagation();
                toggleRow(log.id);
              }}
            />
          );
        },
        enableColumnFilter: false,
        enableSorting: false,
        enableHiding: false,
      },
      {
        id: "timestamp",
        accessorFn: (row) => {
          if (row.type === "dateHeader") return row.date;
          return row.timestamp;
        },
        sortFn: (rowA, rowB) => {
          if (
            rowA.original.type === "dateHeader" ||
            rowB.original.type === "dateHeader"
          ) {
            return 0;
          }
          const dateA = new Date(rowA.original.timestamp).getTime();
          const dateB = new Date(rowB.original.timestamp).getTime();
          return dateA - dateB;
        },
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Time`} />
        ),
        cell: ({ row }) => {
          // Date headers are rendered via renderCustomRow
          if (row.original.type === "dateHeader") {
            return null;
          }

          return (
            <FormattedDateTime
              date={row.original.timestamp}
              relative={false}
              formatOptions={{
                hour: "numeric",
                minute: "2-digit",
                hour12,
                month: undefined,
                day: undefined,
                year: undefined,
              }}
              className="text-muted-foreground text-sm"
            />
          );
        },
        enableColumnFilter: false,
        enableSorting: false, // Chronological feed: order is fixed by the server
      },
      {
        id: "action",
        accessorFn: (row) => {
          if (row.type === "dateHeader") return "";
          return displayRoomSessionAction(
            row.action,
            metaString(row.metadata, "source"),
          );
        },
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Action`} />
        ),
        cell: ({ row }) => {
          if (row.original.type === "dateHeader") return null;

          const log = row.original;
          const action = log.action;
          const config = actionConfig(action, t, log.metadata);
          if (!config) {
            return (
              <span className="text-muted-foreground text-sm">{action}</span>
            );
          }
          const Icon = config.icon;
          const context = actionContext(action, log.targets, log.metadata, t);

          return (
            <div className="flex items-center gap-2">
              <Icon className="text-muted-foreground h-4 w-4 shrink-0" />
              <span className="text-muted-foreground flex flex-col text-sm">
                {config.label}
                {context != null && (
                  <span className="text-muted-foreground text-xs">
                    {context}
                  </span>
                )}
              </span>
            </div>
          );
        },
        enableColumnFilter: true,
        enableSorting: false,
        meta: {
          label: t`Action`,
          variant: "multiSelect" as const,
          options: actionOptions,
        },
      },
      {
        // `auditTarget` (ids), distinct from the Viewer tab's `target`
        // param (labels) so the shared URL never mixes the two semantics.
        id: "auditTarget",
        accessorFn: (row) => {
          if (row.type === "dateHeader") return "";
          return row.targets;
        },
        size: 300,
        minSize: 250,
        maxSize: 400,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Target`} />
        ),
        cell: ({ row }) => {
          if (row.original.type === "dateHeader") return null;
          return (
            <AuditLogTargetCell
              log={row.original}
              organizationSlug={organizationSlug}
              dataroomId={dataroomId}
            />
          );
        },
        enableColumnFilter: true,
        enableSorting: false,
        meta: {
          label: t`Target`,
          variant: "multiSelect" as const,
          options: targetOptions,
          onSearchChange: onTargetSearch,
          optionsTruncatedHint: t`Showing the first 50 matches — keep typing to narrow down`,
        },
      },
      {
        id: "actor",
        accessorFn: (row) => {
          if (row.type === "dateHeader") return "";
          return row.actorName;
        },
        size: 250,
        minSize: 200,
        maxSize: 300,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Actor`} />
        ),
        cell: ({ row }) => {
          if (row.original.type === "dateHeader") return null;

          const log = row.original;
          const actorEmail = metaString(log.metadata, "actorEmail");
          const hasExplicitEmail = Boolean(actorEmail);
          const isNameLikelyEmail = log.actorName.includes("@");
          const viewerName =
            log.actorName && !isNameLikelyEmail ? log.actorName : null;
          const viewerEmail = hasExplicitEmail
            ? actorEmail
            : isNameLikelyEmail
              ? log.actorName
              : null;

          const isViewer = log.actorType === "VIEWER";
          const isAdminUser = log.actorType === "USER";
          const isSystemActor =
            log.actorType === "SYSTEM" || log.actorType === "API";
          const isAgreementAccepted = log.isAgreementAccepted;
          const isInternalVisitor =
            isViewer && metaBoolean(log.metadata, "isInternal") === true;

          return (
            <ViewerCell
              viewerName={viewerName}
              viewerEmail={viewerEmail}
              viewerId={isViewer ? log.actorId : undefined}
              align="left"
              actorType={
                isViewer
                  ? "VIEWER"
                  : isAdminUser
                    ? "USER"
                    : log.actorType === "SYSTEM"
                      ? "SYSTEM"
                      : log.actorType === "API"
                        ? "API"
                        : undefined
              }
              emptyLabel={isSystemActor ? t`System` : undefined}
              isInternal={isInternalVisitor}
              isEmailVerified={log.isEmailVerified}
              isAgreementAccepted={isAgreementAccepted}
            />
          );
        },
        enableColumnFilter: true,
        enableSorting: false,
        meta: {
          label: t`Actor`,
          variant: "multiSelect" as const,
          options: actorOptions,
          onSearchChange: onActorSearch,
          optionsTruncatedHint: t`Showing the first 50 matches — keep typing to narrow down`,
        },
        sortFn: (rowA, rowB) => {
          if (
            rowA.original.type === "dateHeader" ||
            rowB.original.type === "dateHeader"
          ) {
            return 0;
          }
          const nameA = rowA.original.actorName || "";
          const nameB = rowB.original.actorName || "";
          return nameA.localeCompare(nameB);
        },
      },
    ],
    [
      actorOptions,
      actionOptions,
      targetOptions,
      onActorSearch,
      onTargetSearch,
      expandedRows,
      toggleRow,
      organizationSlug,
      dataroomId,
      t,
      hour12,
    ],
  );
}
