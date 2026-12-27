"use client";

import { Trans } from "@lingui/react/macro";

import {
  RECENT_VISITS_VERIFIED_KEY,
  type RecentVisitsSortId,
} from "@/features/analytics";
import {
  ALL_COLS,
  COL_LABELS,
  DEFAULT_COLS,
  type RecentVisitCol,
} from "@/features/content/shared/exports/columns/recentVisitsColumns.ts";
import {
  initialExportDates,
  type ExportInitialDates,
} from "@/features/content/shared/exports/exportDatePresets.ts";
import { setVerifiedParam } from "@/features/content/shared/tables/params/tableParams.ts";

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
  startDate?: Date | null | undefined;
  endDate?: Date | null | undefined;
  sortId?: RecentVisitsSortId | undefined;
  sortDesc?: boolean | undefined;
};

export function ExportRecentVisitsDialog({
  onOpenChange,
  timezone,
  dataroomId,
  groupId,
  verifiedOnly,
  viewers,
  startDate,
  endDate,
  sortId,
  sortDesc,
  rowCount,
}: Props) {
  const tr = useExportTranslate();
  const columns = useColumnCatalog(tr, ALL_COLS, DEFAULT_COLS, COL_LABELS);
  const dates: ExportInitialDates = initialExportDates(
    startDate,
    endDate,
    timezone,
  );

  function buildEndpoint(args: ExportArgs<RecentVisitCol>) {
    return exportEndpoint(args, {
      timezone,
      path: `/api/internal/datarooms/${dataroomId}/analytics/recent-visits/export`,
      dateKeys: { start: "since", end: "until" },
      extra: (params) => {
        if (groupId) params.set("groupId", groupId);
        setVerifiedParam(params, verifiedOnly, RECENT_VISITS_VERIFIED_KEY);
        if (viewers?.length) params.set("viewers", JSON.stringify(viewers));
        if (sortId) params.set("sortId", sortId);
        if (sortDesc !== undefined) params.set("sortDesc", String(sortDesc));
      },
    });
  }

  const viewerNote = viewers && viewers.length > 0 ? viewers.join(", ") : null;

  return (
    <ExportDialog
      onOpenChange={onOpenChange}
      title={<Trans>Export recent visits</Trans>}
      timezone={timezone}
      columns={columns}
      filterNote={verifiedViewerNote(tr, verifiedOnly, viewerNote)}
      rowCount={rowCount}
      fallbackFilename="recent-visits"
      buildEndpoint={buildEndpoint}
      initialPreset={dates.initialPreset}
      initialRange={dates.initialRange}
    />
  );
}
