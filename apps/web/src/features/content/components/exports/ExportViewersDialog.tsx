"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import {
  ALL_COLS,
  COL_LABELS,
  DEFAULT_COLS,
  type ViewerCol,
} from "@/features/content/shared/exports/columns/viewersColumns.ts";
import {
  initialExportDates,
  type ExportInitialDates,
} from "@/features/content/shared/exports/exportDatePresets.ts";
import { setVerifiedParam } from "@/features/content/shared/tables/params/tableParams.ts";
import { AUDIT_VIEWER_VERIFIED } from "@/lib/constants/tableQueryKeys";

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
  viewers?: string[] | undefined;
  targets?: string[] | undefined;
  startDate?: Date | null | undefined;
  endDate?: Date | null | undefined;
};

export function ExportViewersDialog({
  onOpenChange,
  timezone,
  dataroomId,
  groupId,
  verifiedOnly,
  viewers,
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

  function buildEndpoint(args: ExportArgs<ViewerCol>) {
    return exportEndpoint(args, {
      timezone,
      path: `/api/internal/datarooms/${dataroomId}/analytics/viewers/export`,
      dateKeys: { start: "since", end: "until" },
      extra: (params) => {
        if (groupId) params.set("groupId", groupId);
        setVerifiedParam(params, verifiedOnly, AUDIT_VIEWER_VERIFIED);
        if (viewers?.length) params.set("viewers", JSON.stringify(viewers));
        if (targets?.length) params.set("targets", JSON.stringify(targets));
      },
    });
  }

  const viewerNote = viewers && viewers.length > 0 ? viewers.join(", ") : null;
  const hasTargets = Boolean(targets && targets.length > 0);

  let filterNote = verifiedViewerNote(tr, verifiedOnly, viewerNote);
  if (hasTargets) {
    const targetNote = t`This export has the target filter applied.`;
    filterNote = filterNote ? `${filterNote} ${targetNote}` : targetNote;
  }

  return (
    <ExportDialog
      onOpenChange={onOpenChange}
      title={<Trans>Export viewers</Trans>}
      timezone={timezone}
      columns={columns}
      filterNote={filterNote}
      rowCount={rowCount}
      fallbackFilename="viewers"
      buildEndpoint={buildEndpoint}
      initialPreset={dates.initialPreset}
      initialRange={dates.initialRange}
    />
  );
}
