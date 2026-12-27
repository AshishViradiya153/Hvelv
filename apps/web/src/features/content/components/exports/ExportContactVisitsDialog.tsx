"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import {
  ALL_COLS,
  COL_LABELS,
  DEFAULT_COLS,
  type ContactVisitCol,
} from "@/features/content/shared/exports/columns/contactVisitsColumns.ts";
import {
  initialExportDatesFromTable,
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
  viewerId: string;
  contentName?: string | undefined;
  sort?: string | undefined;
  fromIso?: string | null | undefined;
  toIso?: string | null | undefined;
};

export function ExportContactVisitsDialog({
  onOpenChange,
  viewerId,
  timezone,
  contentName,
  sort,
  fromIso,
  toIso,
  rowCount,
}: Props) {
  const { t } = useLingui();
  const tr = useExportTranslate();
  const columns = useColumnCatalog(tr, ALL_COLS, DEFAULT_COLS, COL_LABELS);
  const dates: ExportInitialDates = initialExportDatesFromTable(
    { fromIso, toIso },
    timezone,
  );

  const filterNote = contentName?.trim()
    ? t`This export has the content name filter applied.`
    : null;

  function buildEndpoint(args: ExportArgs<ContactVisitCol>) {
    return exportEndpoint(args, {
      timezone,
      path: `/api/internal/contacts/${viewerId}/visits/export`,
      dateKeys: { start: "since", end: "until" },
      extra: (params) => {
        if (contentName?.trim()) params.set("contentName", contentName.trim());
        if (sort) params.set("sort", sort);
      },
    });
  }

  return (
    <ExportDialog
      onOpenChange={onOpenChange}
      title={<Trans>Export visits</Trans>}
      timezone={timezone}
      columns={columns}
      filterNote={filterNote}
      rowCount={rowCount}
      fallbackFilename="contact-visits"
      buildEndpoint={buildEndpoint}
      initialPreset={dates.initialPreset}
      initialRange={dates.initialRange}
    />
  );
}
