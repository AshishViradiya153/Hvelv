"use client";

import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { CircularProgressCombined } from "@hvelv/ui/components/circularLoading";
import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import { Download } from "@hvelv/ui/components/icons";
import { CustomFieldResponseIcon } from "@hvelv/ui/components/icons/CustomFieldResponseIcon";
import { TimestampInfo } from "@hvelv/ui/components/timestampInfo";
import { cn } from "@hvelv/ui/lib/utils";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { ViewDurationCell } from "@/features/analytics/components/panels/ViewDurationCell";
import { ViewerCell } from "@/features/analytics/components/visits/ViewerCell";
import { hasMeasurableTime } from "@/features/analytics/shared/utils/analytics";

type VisitViewerFields = {
  viewerName: string | null;
  viewerEmail: string | null;
  viewerId?: string | null | undefined;
  isInternal: boolean;
  isEmailVerified: boolean;
  isAgreementAccepted: boolean;
  dataRoomId?: string | null | undefined;
};

type VisitRowWithFields = {
  viewId: string;
  hasCustomFieldResponse: boolean;
};

type VisitMetricsFields = {
  viewDurationTotal: number;
  viewCompletionPercentage: number;
  isDownloadOnly: boolean;
  downloadedAt: Date | string | null;
  viewedAt: Date | string;
  documentType?: string | null | undefined;
  dataRoomId?: string | null | undefined;
};

function viewerDisplayName(
  viewerName: string | null,
  viewerEmail: string | null,
): string {
  return viewerName || viewerEmail || "";
}

export function viewerVisitColumn<T extends VisitViewerFields>(
  labels: { viewer: string; filterPlaceholder: string },
  options?: {
    size?: number | undefined;
    showDataRoom?: boolean | undefined;
    filterKey?: string | undefined;
    enableSorting?: boolean | undefined;
    organizationSlug?: string | undefined;
  },
): ColumnDef<T> {
  const size = options?.size ?? 400;
  const filterKey = options?.filterKey ?? "viewer";
  const enableSorting = options?.enableSorting ?? false;

  return {
    id: filterKey,
    accessorKey: "viewerName",
    size,
    minSize: 200,
    maxSize: 9999,
    header: ({ column }) => (
      <TableColumnHeader column={column} label={labels.viewer} />
    ),
    cell: ({ row }) => {
      const visit = row.original;
      return (
        <ViewerCell
          viewerName={visit.viewerName}
          viewerEmail={visit.viewerEmail}
          viewerId={visit.viewerId}
          organizationSlug={options?.organizationSlug}
          isInternal={visit.isInternal}
          dataRoomId={options?.showDataRoom ? visit.dataRoomId : undefined}
          isEmailVerified={visit.isEmailVerified}
          isAgreementAccepted={visit.isAgreementAccepted}
        />
      );
    },
    enableColumnFilter: true,
    enableSorting,
    meta: {
      label: labels.viewer,
      variant: "text" as const,
      placeholder: labels.filterPlaceholder,
      align: "left",
    },
    ...(enableSorting
      ? {
          sortFn: (rowA: { original: T }, rowB: { original: T }) =>
            viewerDisplayName(
              rowA.original.viewerName,
              rowA.original.viewerEmail,
            ).localeCompare(
              viewerDisplayName(
                rowB.original.viewerName,
                rowB.original.viewerEmail,
              ),
            ),
        }
      : {}),
  };
}

export function customFieldVisitColumn<T extends VisitRowWithFields>(
  labels: { expand: string; collapse: string },
  expandedRows: Set<string>,
  onToggle: (viewId: string) => void,
): ColumnDef<T> {
  return {
    id: "customFieldResponse",
    size: 50,
    minSize: 50,
    maxSize: 50,
    header: () => null,
    cell: ({ row }) => {
      const visit = row.original;
      if (!visit.hasCustomFieldResponse) {
        return null;
      }

      const isExpanded = expandedRows.has(visit.viewId);
      const tooltipText = isExpanded ? labels.collapse : labels.expand;

      return (
        <div role="presentation" onClick={(e) => e.stopPropagation()}>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onToggle(visit.viewId)}
            className={cn(isExpanded && "bg-muted")}
            icon={<CustomFieldResponseIcon size={16} className="h-4 w-4" />}
            tooltip={tooltipText}
          />
        </div>
      );
    },
    enableSorting: false,
    enableHiding: false,
    meta: { align: "center" },
  };
}

export function durationVisitColumn<T extends VisitMetricsFields>(
  label: string,
  naLabel: string,
  options?: { size?: number | undefined; enableSorting?: boolean | undefined },
): ColumnDef<T> {
  const size = options?.size ?? 200;
  const enableSorting = options?.enableSorting ?? false;

  return {
    id: "viewDurationTotal",
    accessorKey: "viewDurationTotal",
    size,
    minSize: 120,
    maxSize: 300,
    header: ({ column }) => <TableColumnHeader column={column} label={label} />,
    cell: ({ row }) => {
      const visit = row.original;
      if (!hasMeasurableTime(visit)) {
        return (
          <div className="flex w-full justify-center">
            <Badge variant="outline" size="xs">
              {naLabel}
            </Badge>
          </div>
        );
      }
      if (visit.viewDurationTotal < 0) {
        return (
          <div className="flex w-full justify-center">
            <span className="text-muted-foreground text-sm">-</span>
          </div>
        );
      }
      return (
        <div className="flex w-full justify-center">
          <ViewDurationCell totalDuration={visit.viewDurationTotal} />
        </div>
      );
    },
    enableColumnFilter: false,
    enableSorting,
    meta: { align: "center" },
    ...(enableSorting
      ? {
          sortFn: (
            rowA: { original: VisitMetricsFields },
            rowB: { original: VisitMetricsFields },
          ) =>
            rowA.original.viewDurationTotal - rowB.original.viewDurationTotal,
        }
      : {}),
  };
}

export function completionVisitColumn<T extends VisitMetricsFields>(
  label: string,
  naLabel: string,
  options?: {
    size?: number | undefined;
    ringSize?: number | undefined;
    enableSorting?: boolean | undefined;
  },
): ColumnDef<T> {
  const size = options?.size ?? 200;
  const ringSize = options?.ringSize ?? 40;
  const enableSorting = options?.enableSorting ?? false;

  return {
    id: "viewCompletionPercentage",
    accessorKey: "viewCompletionPercentage",
    size,
    minSize: 100,
    maxSize: 250,
    header: ({ column }) => <TableColumnHeader column={column} label={label} />,
    cell: ({ row }) => {
      const visit = row.original;
      if (!hasMeasurableTime(visit)) {
        return (
          <div className="flex w-full justify-center">
            <Badge variant="outline" size="xs">
              {naLabel}
            </Badge>
          </div>
        );
      }
      if (visit.viewCompletionPercentage < 0) {
        return (
          <div className="flex w-full justify-center">
            <span className="text-muted-foreground text-sm">-</span>
          </div>
        );
      }
      return (
        <div className="flex w-full items-center justify-center gap-2">
          <CircularProgressCombined
            value={visit.viewCompletionPercentage}
            size={ringSize}
            thickness={3}
          />
        </div>
      );
    },
    enableColumnFilter: false,
    enableSorting,
    meta: { align: "center" },
    ...(enableSorting
      ? {
          sortFn: (
            rowA: { original: VisitMetricsFields },
            rowB: { original: VisitMetricsFields },
          ) =>
            rowA.original.viewCompletionPercentage -
            rowB.original.viewCompletionPercentage,
        }
      : {}),
  };
}

export function downloadedVisitColumn<T extends VisitMetricsFields>(
  label: string,
  options?: {
    size?: number | undefined;
    enableSorting?: boolean | undefined;
    downloadedFromDataroom?: string | undefined;
    downloadedFromDocumentLink?: string | undefined;
    translate?: MsgTr | undefined;
  },
): ColumnDef<T> {
  const size = options?.size ?? 100;
  const enableSorting = options?.enableSorting ?? false;

  return {
    id: "downloaded",
    accessorKey: "downloadedAt",
    size,
    minSize: 80,
    maxSize: 120,
    header: ({ column }) => (
      <div className="flex w-full justify-center">
        <TableColumnHeader column={column} label={label} />
      </div>
    ),
    cell: ({ row }) => {
      const visit = row.original;
      if (!visit.downloadedAt) {
        return (
          <div className="flex w-full justify-center">
            <span className="text-muted-foreground text-sm">-</span>
          </div>
        );
      }

      const dataroomSourceMessage = msg`Dataroom`;
      const documentLinkSourceMessage = msg`Document Link`;
      const downloadedFromMessage = msg`Downloaded from {source}`;
      const fallbackSourceMessage = visit.dataRoomId
        ? dataroomSourceMessage
        : documentLinkSourceMessage;
      const translate = options?.translate;
      const source =
        (visit.dataRoomId
          ? options?.downloadedFromDataroom
          : options?.downloadedFromDocumentLink) ??
        (translate
          ? translate(fallbackSourceMessage)
          : (fallbackSourceMessage.message ?? ""));
      const downloadedFromLabel = translate
        ? translate(downloadedFromMessage, { source })
        : (downloadedFromMessage.message?.replace("{source}", source) ??
          source);

      return (
        <div className="flex w-full justify-center">
          <TimestampInfo
            utcTimestamp={new Date(visit.downloadedAt).toISOString()}
            underline={false}
            label={
              <span
                className="flex items-center"
                aria-label={downloadedFromLabel}
              >
                <Download className="text-muted-foreground h-4 w-4" />
              </span>
            }
          />
        </div>
      );
    },
    enableColumnFilter: false,
    enableSorting,
    meta: { align: "center" },
    ...(enableSorting
      ? {
          sortFn: (
            rowA: { original: VisitMetricsFields },
            rowB: { original: VisitMetricsFields },
          ) => {
            const a = rowA.original.downloadedAt
              ? new Date(rowA.original.downloadedAt).getTime()
              : 0;
            const b = rowB.original.downloadedAt
              ? new Date(rowB.original.downloadedAt).getTime()
              : 0;
            return a - b;
          },
        }
      : {}),
  };
}

export function viewedAtVisitColumn<T extends VisitMetricsFields>(
  label: string,
  options?: { size?: number | undefined; enableSorting?: boolean | undefined },
): ColumnDef<T> {
  const size = options?.size ?? 150;
  const enableSorting = options?.enableSorting ?? false;

  return {
    id: "viewedAt",
    accessorKey: "viewedAt",
    size,
    minSize: 130,
    maxSize: 180,
    header: ({ column }) => (
      <div className="flex w-full justify-center">
        <TableColumnHeader column={column} label={label} />
      </div>
    ),
    cell: ({ row }) => (
      <div className="flex w-full justify-center">
        <FormattedDateTime
          date={row.original.viewedAt}
          className="text-muted-foreground text-sm"
        />
      </div>
    ),
    enableColumnFilter: false,
    enableSorting,
    meta: { align: "center" },
    ...(enableSorting
      ? {
          sortFn: (
            rowA: { original: VisitMetricsFields },
            rowB: { original: VisitMetricsFields },
          ) =>
            new Date(rowA.original.viewedAt).getTime() -
            new Date(rowB.original.viewedAt).getTime(),
        }
      : {}),
  };
}
