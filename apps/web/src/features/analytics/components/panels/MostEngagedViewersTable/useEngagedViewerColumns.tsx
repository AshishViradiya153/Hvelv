"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { Clock, Eye } from "@hvelv/ui/components/icons";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { ViewerCell } from "@/features/analytics";
import { formatDurationSeconds } from "@/features/analytics/shared/utils/analytics.ts";
import type { EngagedViewer } from "@/features/analytics/shared/viewers/documentEngagement.ts";

interface EngagedViewerColumnsProps {
  organizationSlug: string;
}

export function useEngagedViewerColumns({
  organizationSlug,
}: EngagedViewerColumnsProps) {
  const { t } = useLingui();
  return useMemo<ColumnDef<EngagedViewer>[]>(
    () => [
      {
        id: "viewer",
        accessorFn: (viewer) =>
          [viewer.viewerName, viewer.viewerEmail]
            .filter(Boolean)
            .join(" ")
            .toLowerCase() || "anonymous",
        size: 360,
        minSize: 200,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Viewer`} />
        ),
        cell: ({ row }) => {
          const viewer = row.original;
          return (
            <ViewerCell
              viewerId={viewer.viewerId}
              viewerName={viewer.viewerName}
              viewerEmail={viewer.viewerEmail}
              isInternal={viewer.isInternal}
              isEmailVerified={viewer.isEmailVerified}
              organizationSlug={organizationSlug}
              emptyLabel={t`Anonymous`}
            />
          );
        },
        enableColumnFilter: true,
        meta: {
          label: t`Viewer`,
          variant: "text" as const,
          placeholder: t`Filter by viewer...`,
        },
      },
      {
        id: "views",
        accessorKey: "views",
        meta: { align: "center" },
        size: 100,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Views`} />
        ),
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <Eye className="text-muted-foreground h-4 w-4" />
            <span className="text-muted-foreground">{row.original.views}</span>
          </div>
        ),
      },
      {
        id: "avgViewedPercent",
        accessorKey: "avgViewedPercent",
        meta: { align: "center" },
        size: 150,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Avg Viewed %`} />
        ),
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {row.original.avgViewedPercent.toFixed(1)}%
          </span>
        ),
      },
      {
        id: "timeSpent",
        accessorKey: "timeSpentSeconds",
        meta: { align: "center" },
        size: 140,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Time spent`} />
        ),
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <Clock className="text-muted-foreground h-4 w-4" />
            <span className="text-muted-foreground">
              {formatDurationSeconds(row.original.timeSpentSeconds)}
            </span>
          </div>
        ),
      },
      {
        id: "lastDownloaded",
        accessorKey: "lastDownloaded",
        meta: { align: "center" },
        size: 160,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Last Downloaded`} />
        ),
        cell: ({ row }) => {
          const lastDownloaded = row.original.lastDownloaded;
          if (!lastDownloaded) {
            return (
              <span className="text-muted-foreground text-sm">{t`Never`}</span>
            );
          }
          return (
            <FormattedDateTime
              date={lastDownloaded}
              className="text-muted-foreground text-sm"
            />
          );
        },
      },
      {
        id: "lastViewed",
        accessorKey: "lastViewed",
        meta: { align: "center" },
        size: 160,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Last Viewed`} />
        ),
        cell: ({ row }) => (
          <FormattedDateTime
            date={row.original.lastViewed}
            className="text-muted-foreground text-sm"
          />
        ),
      },
    ],
    [t, organizationSlug],
  );
}
