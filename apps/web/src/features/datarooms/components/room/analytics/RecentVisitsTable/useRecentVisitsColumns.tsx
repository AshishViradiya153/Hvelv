"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import {
  Download as DownloadIcon,
  FileText,
  Upload as UploadIcon,
} from "@hvelv/ui/components/icons";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { ExpandRowCell } from "@/components/common/ExpandRowCell";
import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { ViewerCell } from "@/features/analytics";
import type { RecentVisit } from "@/features/analytics/server";

interface RecentVisitsColumnsProps {
  viewerFilterId: string;
  viewerFilterOptions: Array<{ value: string; label: string }>;
  onViewerSearch: (query: string) => void;
  expandedRows: Set<string>;
  toggleRowExpanded: (viewId: string) => void;
}

export function useRecentVisitsColumns({
  viewerFilterId,
  viewerFilterOptions,
  onViewerSearch,
  expandedRows,
  toggleRowExpanded,
}: RecentVisitsColumnsProps) {
  const { t } = useLingui();
  return useMemo<ColumnDef<RecentVisit>[]>(
    () => [
      {
        id: viewerFilterId,
        accessorFn: (row) => row.viewerName || row.viewerEmail || "",
        size: 250,
        minSize: 200,
        maxSize: 9999,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Viewer`} />
        ),
        cell: ({ row }) => {
          const visit = row.original;
          return (
            <ViewerCell
              viewerEmail={visit.viewerEmail}
              viewerName={visit.viewerName}
              viewerId={visit.viewerId}
              isEmailVerified={visit.isEmailVerified}
              isInternal={visit.isInternal}
              isAgreementAccepted={visit.isAgreementAccepted}
            />
          );
        },
        enableColumnFilter: true,
        meta: {
          label: t`Viewer`,
          variant: "multiSelect" as const,
          options: viewerFilterOptions,
          onSearchChange: onViewerSearch,
          optionsTruncatedHint: t`Showing the first 50 matches — keep typing to narrow down`,
        },
      },
      {
        id: "documentsVisited",
        meta: { align: "center" },
        accessorKey: "documentsVisited",
        size: 150,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Documents`} />
        ),
        cell: ({ row }) => {
          const visit = row.original;
          const count = visit.documentsVisited;
          const canExpand = count > 0;

          return (
            <div className="flex items-center gap-1.5">
              {canExpand ? (
                <ExpandRowCell
                  isExpanded={expandedRows.has(visit.viewId)}
                  canExpand
                  onToggle={(e) => {
                    e.stopPropagation();
                    toggleRowExpanded(visit.viewId);
                  }}
                />
              ) : null}
              <FileText className="text-muted-foreground h-4 w-4" />
              <span className="text-muted-foreground">{count}</span>
            </div>
          );
        },
        enableSorting: true,
      },
      {
        id: "downloads",
        meta: { align: "center" },
        accessorKey: "downloads",
        size: 170,
        header: ({ column }) => (
          <TableColumnHeader
            column={column}
            label={t`Documents downloaded in this visit`}
          />
        ),
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <DownloadIcon className="text-muted-foreground h-4 w-4" />
            <span className="text-muted-foreground">
              {row.original.downloads}
            </span>
          </div>
        ),
        enableSorting: true,
      },
      {
        id: "uploads",
        meta: { align: "center" },
        accessorKey: "uploadCount",
        size: 130,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Files uploaded`} />
        ),
        cell: ({ row }) => {
          const visit = row.original;
          const count = visit.uploadCount;
          const canExpand = count > 0;

          return (
            <div className="flex items-center gap-1.5">
              {canExpand ? (
                <ExpandRowCell
                  isExpanded={expandedRows.has(visit.viewId)}
                  canExpand
                  onToggle={(e) => {
                    e.stopPropagation();
                    toggleRowExpanded(visit.viewId);
                  }}
                />
              ) : null}
              <UploadIcon className="text-muted-foreground h-4 w-4" />
              <span className="text-muted-foreground">{count}</span>
            </div>
          );
        },
        enableSorting: true,
      },
      {
        id: "firstVisited",
        meta: { align: "center" },
        accessorKey: "firstVisited",
        size: 150,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`First Visited`} />
        ),
        cell: ({ row }) => (
          <FormattedDateTime
            date={row.original.firstVisited}
            className="text-muted-foreground text-sm"
            relative={false}
          />
        ),
        enableSorting: true,
      },
      {
        id: "lastVisited",
        meta: { align: "center" },
        accessorKey: "lastVisited",
        size: 150,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Last Visited`} />
        ),
        cell: ({ row }) => (
          <FormattedDateTime
            date={row.original.lastVisited}
            className="text-muted-foreground text-sm"
            relative={false}
          />
        ),
        enableSorting: true,
      },
    ],
    [
      viewerFilterId,
      t,
      viewerFilterOptions,
      onViewerSearch,
      expandedRows,
      toggleRowExpanded,
    ],
  );
}
