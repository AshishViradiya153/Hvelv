"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import {
  ArrowUpRight,
  Clock,
  Download as DownloadIcon,
  Eye,
  Users,
} from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { ExpandRowCell } from "@/components/common/ExpandRowCell";
import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { HoverPrefetchLink as Link } from "@/components/common/HoverPrefetchLink";
import { formatDurationSeconds } from "@/features/analytics";
import type { MostVisitedDocument } from "@/features/analytics/server";
import { DocumentTypeIcon } from "@/features/documents";
import { getDataroomDocDetailUrl } from "@/lib/utils/routes/dataroomRoutes";

interface MostVisitedColumnsProps {
  organizationSlug: string;
  dataroomId: string;
  expandedRows: Set<string>;
  toggleRowExpanded: (documentId: string) => void;
}

export function useMostVisitedColumns({
  organizationSlug,
  dataroomId,
  expandedRows,
  toggleRowExpanded,
}: MostVisitedColumnsProps) {
  const { t } = useLingui();
  return useMemo<ColumnDef<MostVisitedDocument>[]>(
    () => [
      {
        id: "expand",
        meta: { align: "center" },
        size: 50,
        minSize: 50,
        maxSize: 50,
        header: () => null,
        cell: ({ row }) => {
          const doc = row.original;
          const canExpand = doc.views > 0;
          return (
            <ExpandRowCell
              isExpanded={expandedRows.has(doc.documentId)}
              canExpand={canExpand}
              onToggle={(e) => {
                e.stopPropagation();
                toggleRowExpanded(doc.documentId);
              }}
            />
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
      {
        id: "document",
        accessorKey: "documentName",
        size: 400,
        minSize: 200,
        maxSize: 9999,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Document`} />
        ),
        cell: ({ row }) => {
          const doc = row.original;
          const documentUrl = getDataroomDocDetailUrl(
            organizationSlug,
            dataroomId,
            doc.documentId,
          );
          return (
            <Link
              href={documentUrl}
              className="group flex min-w-0 items-center gap-2 underline-offset-3 hover:underline hover:decoration-dotted"
              onClick={(e) => e.stopPropagation()}
            >
              <DocumentTypeIcon
                value={doc.documentContentType ?? doc.documentType}
                className=""
                size={20}
              />
              <ScrollText>{doc.documentName}</ScrollText>
              <ArrowUpRight className="text-muted-foreground h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          );
        },
        enableColumnFilter: true,
        enableSorting: true,
        meta: {
          label: t`Document`,
          variant: "text" as const,
          placeholder: t`Filter by document name...`,
        },
      },
      {
        id: "views",
        meta: { align: "center" },
        accessorKey: "views",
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
        enableSorting: true,
      },
      {
        id: "visitors",
        meta: { align: "center" },
        accessorKey: "visitors",
        size: 100,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Visitors`} />
        ),
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <Users className="text-muted-foreground h-4 w-4" />
            <span className="text-muted-foreground">
              {row.original.visitors}
            </span>
          </div>
        ),
        enableSorting: true,
      },
      {
        id: "downloads",
        meta: { align: "center" },
        accessorKey: "downloads",
        size: 130,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Document downloads`} />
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
        id: "timeSpent",
        meta: { align: "center" },
        accessorKey: "timeSpentAverageMs",
        size: 150,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Avg Time`} />
        ),
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <Clock className="text-muted-foreground h-4 w-4" />
            <span className="text-muted-foreground">
              {formatDurationSeconds(row.original.timeSpentAverageMs / 1000)}
            </span>
          </div>
        ),
        enableSorting: true,
      },
      {
        id: "lastViewed",
        meta: { align: "center" },
        accessorKey: "lastViewed",
        size: 150,
        header: ({ column }) => (
          <TableColumnHeader column={column} label={t`Last Viewed`} />
        ),
        cell: ({ row }) => {
          const lastViewed = row.original.lastViewed;
          if (!lastViewed) {
            return (
              <span className="text-muted-foreground text-sm">{t`Never`}</span>
            );
          }
          return (
            <FormattedDateTime
              date={lastViewed}
              className="text-muted-foreground text-sm"
            />
          );
        },
        enableSorting: true,
      },
    ],
    [t, expandedRows, toggleRowExpanded, organizationSlug, dataroomId],
  );
}
