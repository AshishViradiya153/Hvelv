"use client";

import { Trans } from "@lingui/react/macro";

import {
  ALL_COLS,
  COL_LABELS,
  DEFAULT_COLS,
  type CollectVisitCol,
} from "@/features/content/shared/exports/columns/collectVisitsColumns.ts";
import {
  initialExportDatesFromTable,
  type ExportInitialDates,
} from "@/features/content/shared/exports/exportDatePresets.ts";
import {
  setVerifiedParam,
  setViewerParam,
} from "@/features/content/shared/tables/params/tableParams.ts";
import { cvVerifiedKey } from "@/lib/constants/tableQueryKeys";

import { ExportDialog, type ExportArgs } from "./ExportDialog";
import { exportEndpoint } from "./ExportDialog/exportEndpoint";
import type { ExportDialogBaseProps } from "./ExportDialog/types";
import {
  useColumnCatalog,
  useExportTranslate,
} from "./ExportDialog/useColumnCatalog";
import { verifiedViewerNote } from "./verifiedViewerNote";

type Props = ExportDialogBaseProps & {
  verifiedOnly: boolean;
  viewer: string | null | undefined;
  linkId?: string | undefined;
  sort?: string | undefined;
  fromIso?: string | null | undefined;
  toIso?: string | null | undefined;
};

export function ExportCollectVisitsDialog({
  onOpenChange,
  timezone,
  verifiedOnly,
  viewer,
  linkId,
  sort,
  fromIso,
  toIso,
  rowCount,
}: Props) {
  const tr = useExportTranslate();
  const columns = useColumnCatalog(tr, ALL_COLS, DEFAULT_COLS, COL_LABELS);
  const dates: ExportInitialDates = initialExportDatesFromTable(
    { fromIso, toIso },
    timezone,
  );

  function buildEndpoint(args: ExportArgs<CollectVisitCol>) {
    return exportEndpoint(args, {
      timezone,
      path: linkId
        ? `/api/internal/links/${linkId}/collect-visits/export`
        : `/api/internal/collect-visits/export`,
      dateKeys: { start: "since", end: "until" },
      extra: (params) => {
        setVerifiedParam(params, verifiedOnly, cvVerifiedKey(linkId));
        setViewerParam(params, viewer ?? undefined);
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
      filterNote={verifiedViewerNote(tr, verifiedOnly, viewer)}
      rowCount={rowCount}
      fallbackFilename="collect-visits"
      buildEndpoint={buildEndpoint}
      initialPreset={dates.initialPreset}
      initialRange={dates.initialRange}
    />
  );
}
