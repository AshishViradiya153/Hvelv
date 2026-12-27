"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";

import { ExportColumnsSection } from "./ExportColumnsSection";
import { ExportDateRangeSection } from "./ExportDateRangeSection";
import { ExportFormatSection } from "./ExportFormatSection";
import { ExportSummaryNote } from "./ExportSummaryNote";
import type { Props } from "./types";
import { useExportDialog } from "./useExportDialog";

/** Remount while open to reset form. */
export function ExportDialog<T extends string>(props: Props<T>) {
  const { t } = useLingui();
  const {
    preset,
    setPreset,
    customRange,
    setCustomRange,
    colMode,
    applyColMode,
    format,
    setFormat,
    toggleCol,
    selected,
    busy,
    colError,
    presetNames,
    colModeLabels,
    sideLabels,
    customLabel,
    zoneLabel,
    summaryRangeLabel,
    rowCount,
    canExport,
    handleOpenChange,
    onExport,
  } = useExportDialog(props);

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent
        size="large"
        className="flex max-h-[min(90dvh,36rem)] flex-col gap-0 overflow-hidden"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle className="font-medium">{props.title}</DialogTitle>
        </DialogHeader>

        <DialogSection className="min-h-0 flex-1 space-y-5 overflow-y-auto">
          <ExportSummaryNote
            summaryRangeLabel={summaryRangeLabel}
            zoneLabel={zoneLabel}
            filterNote={props.filterNote}
            rowCount={rowCount}
          />

          <ExportDateRangeSection
            preset={preset}
            onPresetChange={setPreset}
            presetNames={presetNames}
            sideLabels={sideLabels}
            customLabel={customLabel}
            customRange={customRange}
            onCustomRangeChange={setCustomRange}
            timezone={props.timezone}
            zoneLabel={zoneLabel}
          />

          <ExportColumnsSection
            colMode={colMode}
            onColModeChange={applyColMode}
            colModeLabels={colModeLabels}
            columns={props.columns}
            selected={selected}
            onToggleCol={toggleCol}
            colError={colError}
          />

          <ExportFormatSection format={format} onFormatChange={setFormat} />
        </DialogSection>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleOpenChange(false)}
            text={t`Cancel`}
          />
          <Button
            type="button"
            size="sm"
            onClick={onExport}
            disabled={busy || !canExport}
            loading={busy}
            text={t`Export`}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export type { ExportArgs } from "./types";
