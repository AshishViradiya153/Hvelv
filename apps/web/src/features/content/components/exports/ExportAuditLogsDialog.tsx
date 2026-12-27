/* @license Enterprise */

"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import {
  ALL_COLS,
  COL_LABELS,
  DEFAULT_COLS,
  type AuditLogCol,
} from "@/features/content/shared/exports/columns/auditLogColumns.ts";
import {
  initialExportDates,
  type ExportInitialDates,
} from "@/features/content/shared/exports/exportDatePresets.ts";
import { setVerifiedParam } from "@/features/content/shared/tables/params/tableParams.ts";
import { AUDIT_LOG_VERIFIED } from "@/lib/constants/tableQueryKeys";

import { ExportDialog, type ExportArgs } from "./ExportDialog";
import { exportEndpoint } from "./ExportDialog/exportEndpoint";
import type { ExportDialogBaseProps } from "./ExportDialog/types";
import {
  useColumnCatalog,
  useExportTranslate,
} from "./ExportDialog/useColumnCatalog";
import { verifiedViewerNote } from "./verifiedViewerNote";

type Props = ExportDialogBaseProps & {
  dataroomId: string;
  groupId?: string | undefined;
  verifiedOnly: boolean;
  actorType: "VIEWER" | "all";
  actors?: string[] | undefined;
  actions?: string[] | undefined;
  targets?: string[] | undefined;
  startDate?: Date | null | undefined;
  endDate?: Date | null | undefined;
};

export function ExportAuditLogsDialog({
  onOpenChange,
  timezone,
  dataroomId,
  groupId,
  verifiedOnly,
  actorType,
  actors,
  actions,
  targets,
  startDate,
  endDate,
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

  function buildEndpoint(args: ExportArgs<AuditLogCol>) {
    return exportEndpoint(args, {
      timezone,
      path: `/api/internal/datarooms/${dataroomId}/audit-logs/export`,
      dateKeys: { start: "since", end: "until" },
      extra: (params) => {
        if (groupId) params.set("groupId", groupId);
        params.set("actorType", actorType);
        setVerifiedParam(params, verifiedOnly, AUDIT_LOG_VERIFIED);
        if (actors?.length) params.set("actors", JSON.stringify(actors));
        if (actions?.length) params.set("actions", JSON.stringify(actions));
        if (targets?.length) params.set("targets", JSON.stringify(targets));
      },
    });
  }

  let filterNote = verifiedViewerNote(tr, verifiedOnly, null);
  if (actors?.length || actions?.length || targets?.length) {
    const filtersNote = t`This export has the actor, action, or target filters applied.`;
    filterNote = filterNote ? `${filterNote} ${filtersNote}` : filtersNote;
  }

  return (
    <ExportDialog
      onOpenChange={onOpenChange}
      title={<Trans>Export audit log</Trans>}
      timezone={timezone}
      columns={columns}
      filterNote={filterNote}
      rowCount={rowCount}
      fallbackFilename="audit-log"
      buildEndpoint={buildEndpoint}
      initialPreset={dates.initialPreset}
      initialRange={dates.initialRange}
    />
  );
}
