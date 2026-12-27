"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import {
  ALL_COLS,
  COL_LABELS,
  DEFAULT_COLS,
  type VisitCol,
} from "@/features/content/shared/exports/columns/docVisitsColumns.ts";
import {
  initialExportDatesFromTable,
  type ExportInitialDates,
} from "@/features/content/shared/exports/exportDatePresets.ts";
import {
  setFlagParam,
  setVerifiedParam,
  setViewerParam,
} from "@/features/content/shared/tables/params/tableParams.ts";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";

import { ExportDialog, type ExportArgs } from "./ExportDialog";
import { exportEndpoint } from "./ExportDialog/exportEndpoint";
import type { ExportDialogBaseProps } from "./ExportDialog/types";
import {
  useColumnCatalog,
  useExportTranslate,
} from "./ExportDialog/useColumnCatalog";
import { verifiedViewerNote } from "./verifiedViewerNote";

type Props = ExportDialogBaseProps & {
  documentId: string;
  dataroomId?: string | undefined;
  verifiedOnly: boolean;
  viewer: string | null | undefined;
  fromIso?: string | null | undefined;
  toIso?: string | null | undefined;
  downloadedOnly?: boolean | undefined;
  agreementOnly?: boolean | undefined;
  internalOnly?: boolean | undefined;
};

export function ExportVisitsDialog({
  onOpenChange,
  documentId,
  dataroomId,
  timezone,
  verifiedOnly,
  viewer,
  fromIso,
  toIso,
  downloadedOnly = false,
  agreementOnly = false,
  internalOnly = false,
  rowCount,
}: Props) {
  const { t } = useLingui();
  const tr = useExportTranslate();
  const columns = useColumnCatalog(tr, ALL_COLS, DEFAULT_COLS, COL_LABELS);
  const dates: ExportInitialDates = initialExportDatesFromTable(
    { fromIso, toIso },
    timezone,
  );

  const notes = [
    dataroomId ? t`This export is limited to this data room.` : null,
    verifiedViewerNote(tr, verifiedOnly, viewer),
    downloadedOnly ? t`This export has the downloaded filter applied.` : null,
    agreementOnly ? t`This export has the agreement filter applied.` : null,
    internalOnly ? t`This export has the internal filter applied.` : null,
  ].filter((note): note is string => Boolean(note));

  function buildEndpoint(args: ExportArgs<VisitCol>) {
    return exportEndpoint(args, {
      timezone,
      path: `/api/internal/documents/${documentId}/visits/export`,
      dateKeys: {
        start: QUERY_KEYS.documentVisits.createdFrom,
        end: QUERY_KEYS.documentVisits.createdTo,
      },
      extra: (params) => {
        if (dataroomId) params.set("dataroomId", dataroomId);
        setVerifiedParam(
          params,
          verifiedOnly,
          QUERY_KEYS.documentVisits.verifiedOnly,
        );
        setViewerParam(params, viewer ?? undefined);
        setFlagParam(
          params,
          downloadedOnly,
          QUERY_KEYS.documentVisits.downloaded,
        );
        setFlagParam(
          params,
          agreementOnly,
          QUERY_KEYS.documentVisits.agreement,
        );
        setFlagParam(params, internalOnly, QUERY_KEYS.documentVisits.internal);
      },
    });
  }

  return (
    <ExportDialog
      onOpenChange={onOpenChange}
      title={<Trans>Export visits</Trans>}
      timezone={timezone}
      columns={columns}
      filterNote={notes.length > 0 ? notes.join(" ") : null}
      rowCount={rowCount}
      fallbackFilename="document-visits"
      buildEndpoint={buildEndpoint}
      initialPreset={dates.initialPreset}
      initialRange={dates.initialRange}
    />
  );
}
