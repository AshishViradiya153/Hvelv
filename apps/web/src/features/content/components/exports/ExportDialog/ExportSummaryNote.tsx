"use client";

import { Plural, Trans } from "@lingui/react/macro";

import { Info } from "@hvelv/ui/components/icons";

import { EXPORT_MAX_ROWS } from "@/features/content/shared/exports/exportColumns.ts";

interface ExportSummaryNoteProps {
  summaryRangeLabel: string;
  zoneLabel: string;
  filterNote?: string | null | undefined;
  /** `null` means the count is unknown (the range changed), not zero matches. */
  rowCount: number | null;
}

export function ExportSummaryNote({
  summaryRangeLabel,
  zoneLabel,
  filterNote,
  rowCount,
}: ExportSummaryNoteProps) {
  const maxRows = EXPORT_MAX_ROWS;
  const capped = rowCount != null && rowCount > maxRows;
  return (
    <div className="bg-muted/70 text-muted-foreground -mx-1 space-y-1 rounded-md px-2.5 py-2 text-xs">
      <div className="flex items-start gap-2">
        <Info className="mt-px size-3.5 shrink-0 opacity-60" />
        <div className="min-w-0 space-y-0.5">
          <p>
            <span className="text-foreground font-medium">
              {summaryRangeLabel}
            </span>
            <span className="text-muted-foreground">
              {" · "}
              {zoneLabel}
              {" · "}
            </span>
            {rowCount != null ? (
              <Plural value={rowCount} one="# row" other="# rows" />
            ) : (
              <Trans>Up to {maxRows} rows</Trans>
            )}
          </p>
          {capped ? (
            <p className="text-foreground">
              <Trans>
                This export will be capped at {maxRows} rows. Narrow the filters
                to export more.
              </Trans>
            </p>
          ) : null}
          {filterNote ? <p>{filterNote}</p> : null}
        </div>
      </div>
    </div>
  );
}
