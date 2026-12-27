"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import type { MostVisitedSortId } from "@/features/analytics";
import {
  ALL_COLS,
  COL_LABELS,
  DEFAULT_COLS,
  type MostVisitedCol,
} from "@/features/content/shared/exports/columns/mostVisitedColumns.ts";
import {
  initialExportDates,
  type ExportInitialDates,
} from "@/features/content/shared/exports/exportDatePresets.ts";

import { ExportDialog, type ExportArgs } from "./ExportDialog";
import { exportEndpoint } from "./ExportDialog/exportEndpoint";
import type { ExportDialogBaseProps } from "./ExportDialog/types";
import {
  useColumnCatalog,
  useExportTranslate,
} from "./ExportDialog/useColumnCatalog";

type Props = ExportDialogBaseProps & {
  dataroomId: string;
  groupId?: string | undefined;
  documentName?: string | undefined;
  startDate?: Date | null | undefined;
  endDate?: Date | null | undefined;
  sortId?: MostVisitedSortId | undefined;
  sortDesc?: boolean | undefined;
};

export function ExportMostVisitedDialog({
  onOpenChange,
  timezone,
  dataroomId,
  groupId,
  documentName,
  startDate,
  endDate,
  sortId,
  sortDesc,
  rowCount,
}: Props) {
  const { t } = useLingui();
  const tr = useExportTranslate();
  const columns = useColumnCatalog(tr, ALL_COLS, DEFAULT_COLS, COL_LABELS);
  const dates: ExportInitialDates = initialExportDates(
    startDate,
    endDate,
    timezone,
  );

  const filterNote = documentName?.trim()
    ? t`This export has the document name filter applied.`
    : null;

  function buildEndpoint(args: ExportArgs<MostVisitedCol>) {
    return exportEndpoint(args, {
      timezone,
      path: `/api/internal/datarooms/${dataroomId}/analytics/most-visited-documents/export`,
      dateKeys: { start: "since", end: "until" },
      extra: (params) => {
        if (groupId) params.set("groupId", groupId);
        if (documentName) params.set("documentName", documentName);
        if (sortId) params.set("sortId", sortId);
        if (sortDesc !== undefined) params.set("sortDesc", String(sortDesc));
      },
    });
  }

  return (
    <ExportDialog
      onOpenChange={onOpenChange}
      title={<Trans>Export most visited</Trans>}
      timezone={timezone}
      columns={columns}
      filterNote={filterNote}
      rowCount={rowCount}
      fallbackFilename="most-visited-documents"
      buildEndpoint={buildEndpoint}
      initialPreset={dates.initialPreset}
      initialRange={dates.initialRange}
    />
  );
}
