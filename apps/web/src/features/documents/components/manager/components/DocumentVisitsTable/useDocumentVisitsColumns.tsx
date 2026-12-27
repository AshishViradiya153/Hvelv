"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import { CustomFieldResponseIcon } from "@hvelv/ui/components/icons/CustomFieldResponseIcon";
import { cn } from "@hvelv/ui/lib/utils";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { ExpandRowCell } from "@/components/common/ExpandRowCell";
import {
  completionVisitColumn,
  downloadedVisitColumn,
  durationVisitColumn,
  viewedAtVisitColumn,
  viewerVisitColumn,
} from "@/components/common/visitTableColumns";
import { isLinkDocumentType } from "@/features/analytics";
import type { DocumentVisitSummary } from "@/features/analytics/server";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";

export interface VisitColumnsOptions {
  analyticsExpandedRows: Set<string>;
  customFieldExpandedRows: Set<string>;
  toggleAnalyticsExpanded: (viewId: string) => void;
  toggleCustomFieldExpanded: (viewId: string) => void;
  organizationSlug?: string | undefined;
  documentType?: string | null | undefined;
}

export function useDocumentVisitsColumns({
  analyticsExpandedRows,
  customFieldExpandedRows,
  toggleAnalyticsExpanded,
  toggleCustomFieldExpanded,
  organizationSlug,
  documentType,
}: VisitColumnsOptions) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const isLinkDocument = isLinkDocumentType(documentType);

  const columns = useMemo<ColumnDef<DocumentVisitSummary>[]>(
    () => [
      {
        id: "expand",
        meta: { align: "center" },
        size: 50,
        minSize: 50,
        maxSize: 50,
        header: () => null,
        cell: ({ row }) => {
          const visit = row.original;
          return (
            <ExpandRowCell
              isExpanded={analyticsExpandedRows.has(visit.viewId)}
              canExpand={!!visit.documentId}
              onToggle={(e) => {
                e.stopPropagation();
                toggleAnalyticsExpanded(visit.viewId);
              }}
            />
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
      viewerVisitColumn<DocumentVisitSummary>(
        {
          viewer: t`Viewer`,
          filterPlaceholder: t`Filter by viewer...`,
        },
        {
          showDataRoom: true,
          filterKey: QUERY_KEYS.documentVisits.viewer,
          organizationSlug,
        },
      ),
      ...(isLinkDocument
        ? []
        : [
            durationVisitColumn<DocumentVisitSummary>(t`View Duration`, t`N/A`),
            completionVisitColumn<DocumentVisitSummary>(t`Completion`, t`N/A`),
          ]),
      downloadedVisitColumn<DocumentVisitSummary>(t`Downloaded`, {
        downloadedFromDataroom: t`Dataroom`,
        downloadedFromDocumentLink: t`Document Link`,
        translate: tr,
      }),
      viewedAtVisitColumn<DocumentVisitSummary>(t`Viewed At`),
      {
        id: "actions",
        meta: { align: "right" },
        size: 60,
        minSize: 60,
        maxSize: 60,
        header: () => <span className="sr-only">{t`Actions`}</span>,
        cell: ({ row }) => {
          const visit = row.original;
          if (!visit.hasCustomFieldResponse) {
            return null;
          }

          const isExpanded = customFieldExpandedRows.has(visit.viewId);
          const tooltipText = isExpanded
            ? t`Collapse custom field response`
            : t`Expand custom field response`;

          return (
            <div
              role="presentation"
              className="flex w-full items-center justify-end"
              onClick={(e) => e.stopPropagation()}
            >
              <Button
                variant="ghost"
                size="icon"
                onClick={() => toggleCustomFieldExpanded(visit.viewId)}
                className={cn(isExpanded && "bg-muted")}
                icon={<CustomFieldResponseIcon size={16} className="h-4 w-4" />}
                tooltip={tooltipText}
              />
            </div>
          );
        },
        enableSorting: false,
        enableHiding: false,
      },
    ],
    [
      analyticsExpandedRows,
      customFieldExpandedRows,
      isLinkDocument,
      toggleAnalyticsExpanded,
      toggleCustomFieldExpanded,
      organizationSlug,
      t,
      tr,
    ],
  );

  return columns;
}
