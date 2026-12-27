"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { ExpandRowCell } from "@/components/common/ExpandRowCell";
import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import {
  AUDIT_TARGET_TYPES,
  ViewerCell,
  type AuditTargetType,
} from "@/features/analytics";
import type { AuditViewer } from "@/features/analytics/server";
import { useUserFormatPrefs } from "@/hooks/preferences/useUserFormatPrefs";

import { AuditTargetCellView } from "../AuditLogTargetCell";
import { actionConfig } from "../Constants";

interface AuditViewerColumnsProps {
  expandedViewIds: Set<string>;
  onToggleExpand: (viewId: string) => void;
  viewerOptions: Array<{ value: string; label: string }>;
  targetOptions: Array<{ value: string; label: string }>;
  onViewerSearch: (query: string) => void;
  onTargetSearch: (query: string) => void;
  organizationSlug: string;
  dataroomId: string;
}

export function useAuditViewerColumns({
  expandedViewIds,
  onToggleExpand,
  viewerOptions,
  targetOptions,
  onViewerSearch,
  onTargetSearch,
  organizationSlug,
  dataroomId,
}: AuditViewerColumnsProps) {
  const { t } = useLingui();
  const { hour12 } = useUserFormatPrefs();

  return useMemo<ColumnDef<AuditViewer>[]>(
    () => [
      {
        id: "expand",
        meta: { align: "center" },
        size: 40,
        minSize: 40,
        maxSize: 40,
        header: () => null,
        cell: ({ row }) => {
          const isExpanded = expandedViewIds.has(row.original.viewId);

          return (
            <ExpandRowCell
              isExpanded={isExpanded}
              canExpand={true}
              onToggle={(e) => {
                e.stopPropagation();
                onToggleExpand(row.original.viewId);
              }}
            />
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
      {
        id: "viewer",
        accessorFn: (row) => {
          return row.viewerName || row.viewerEmail || "";
        },
        size: 300,
        minSize: 250,
        maxSize: 400,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Viewer`} />
        ),
        cell: ({ row }) => {
          const viewer = row.original;
          return (
            <ViewerCell
              viewerName={viewer.viewerName}
              viewerEmail={viewer.viewerEmail}
              viewerId={viewer.viewerId}
              align="left"
              actorType="VIEWER"
              isInternal={viewer.isInternal}
              isEmailVerified={viewer.isEmailVerified}
              isAgreementAccepted={viewer.isAgreementAccepted}
            />
          );
        },
        enableColumnFilter: true,
        enableSorting: false, // Chronological feed: order is fixed by the server
        meta: {
          label: t`Viewer`,
          variant: "multiSelect" as const,
          options: viewerOptions,
          onSearchChange: onViewerSearch,
          optionsTruncatedHint: t`Showing the first 50 matches — keep typing to narrow down`,
        },
        sortFn: (rowA, rowB) => {
          const nameA =
            rowA.original.viewerName || rowA.original.viewerEmail || "";
          const nameB =
            rowB.original.viewerName || rowB.original.viewerEmail || "";
          return nameA.localeCompare(nameB);
        },
      },
      {
        id: "action",
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Action`} />
        ),
        cell: ({ row }) => {
          const action = row.original.action;
          const config = actionConfig(action, t);
          if (!config) {
            return (
              <span className="text-muted-foreground text-sm">{action}</span>
            );
          }
          const Icon = config.icon;
          return (
            <div className="flex items-center gap-2">
              <Icon className="text-muted-foreground h-4 w-4 shrink-0" />
              <span className="text-muted-foreground text-sm">
                {config.label}
              </span>
            </div>
          );
        },
        enableColumnFilter: false,
        enableSorting: false,
      },
      {
        id: "target",
        accessorFn: (row) => {
          return row.targetName || "";
        },
        size: 300,
        minSize: 250,
        maxSize: 400,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Target`} />
        ),
        cell: ({ row }) => {
          const viewer = row.original;
          if (!viewer.targetName) {
            return <span className="text-muted-foreground text-sm">-</span>;
          }
          return (
            <AuditTargetCellView
              targets={[
                {
                  type: (AUDIT_TARGET_TYPES as readonly string[]).includes(
                    viewer.targetType ?? "link",
                  )
                    ? ((viewer.targetType ?? "link") as AuditTargetType)
                    : "link",
                  id: viewer.targetId ?? "",
                  metadata: { name: viewer.targetName },
                },
              ]}
              action={viewer.action}
              metadata={null}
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
        sortFn: (rowA, rowB) => {
          const nameA = rowA.original.targetName || "";
          const nameB = rowB.original.targetName || "";
          return nameA.localeCompare(nameB);
        },
      },
      {
        id: "visitedAt",
        accessorKey: "visitedAt",
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Visited`} />
        ),
        cell: ({ row }) => {
          const date = new Date(row.original.visitedAt);
          return (
            <FormattedDateTime
              date={date}
              relative={false}
              formatOptions={{
                month: "short",
                day: "numeric",
                year: "numeric",
                hour: "numeric",
                minute: "2-digit",
                hour12,
              }}
              className="text-muted-foreground text-sm"
            />
          );
        },
        enableColumnFilter: false,
        enableSorting: false,
      },
    ],
    [
      expandedViewIds,
      viewerOptions,
      targetOptions,
      onViewerSearch,
      onTargetSearch,
      t,
      onToggleExpand,
      hour12,
      organizationSlug,
      dataroomId,
    ],
  );
}
