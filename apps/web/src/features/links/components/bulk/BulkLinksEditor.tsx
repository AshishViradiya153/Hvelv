"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import type { BulkLinkCsvColumn } from "@hvelv/shared/lib/parseLinkCsv";
import { Button } from "@hvelv/ui/components/button";
import { Plus } from "@hvelv/ui/components/icons";
import { Label } from "@hvelv/ui/components/label";
import { Switch } from "@hvelv/ui/components/switch";
import { EditableDataGrid, type GridCol } from "@hvelv/ui/editableDataGrid";

import { useBulkGridStore } from "@/features/links/components/hooks/useBulkGridStore";
import type { DraftRow } from "@/features/links/shared/bulk/bulkCreateLinkMapper.ts";
import { BOOL_CSV_COLUMNS } from "@/features/links/shared/core/linkCreateContext.ts";

const EMPTY_ROWS: DraftRow[] = [];
const EMPTY_COLUMNS: BulkLinkCsvColumn[] = [];

interface BulkLinksEditorProps {
  rows: DraftRow[];
  columns: BulkLinkCsvColumn[];
  boolDefaults: Partial<Record<BulkLinkCsvColumn, boolean>>;
  summary: {
    valid: number;
    error: number;
    empty: number;
  };
  showErrorsOnly: boolean;
  onShowErrorsOnlyChange: (v: boolean) => void;
  onCellUpdate: (
    rowId: string,
    column: BulkLinkCsvColumn,
    value: string,
  ) => void;
  onAddRows: (count?: number) => void;
  onDeleteRows: (ids: Set<string>) => void;
  onDuplicateRow: (rowId: string) => void;
  rowInvalidation?: { gen: number; rows: number[] } | undefined;
}

export function BulkLinksEditor({
  rows = EMPTY_ROWS,
  columns = EMPTY_COLUMNS,
  boolDefaults,
  summary,
  showErrorsOnly,
  onShowErrorsOnlyChange,
  onCellUpdate,
  onAddRows,
  onDeleteRows,
  onDuplicateRow,
  rowInvalidation,
}: BulkLinksEditorProps) {
  const { t } = useLingui();

  const columnLabels = useMemo(
    (): Record<BulkLinkCsvColumn, string> => ({
      name: t`Name`,
      allow_list: t`Allow list`,
      deny_list: t`Deny list`,
      expires_at: t`Expires`,
      password: t`Password`,
      allow_download: t`Download`,
      email_protection: t`Email protection`,
      email_authentication: t`Email authentication`,
      view_notifications: t`View notifications`,
      pause_when_muted: t`Pause when muted`,
      disable_playback_speed: t`Disable playback speed`,
      disable_fast_forward: t`Disable fast forward`,
      allow_folder_uploads: t`Folder uploads`,
      manage_replace: t`Replace uploads`,
      manage_version: t`Version updates`,
      manage_delete: t`Delete uploads`,
      custom_slug: t`Slug`,
    }),
    [t],
  );

  const gridColumns = useMemo<GridCol[]>(
    () =>
      columns.map((column) => ({
        id: column,
        title: columnLabels[column],
        kind: BOOL_CSV_COLUMNS.has(column) ? "boolean" : "text",
      })),
    [columnLabels, columns],
  );

  const structKey = useMemo(() => rows.map((row) => row.id).join("|"), [rows]);

  const grid = useBulkGridStore({
    rows,
    boolDefaults,
    onCellUpdate,
    onDuplicateRow,
    onDeleteRows,
  });

  const { valid: validCount, error: errorCount, empty: emptyCount } = summary;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div
        className="bg-muted/30 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
        role="status"
        aria-live="polite"
      >
        <span>
          {emptyCount > 0
            ? t`${validCount} valid · ${errorCount} errors · ${emptyCount} empty`
            : t`${validCount} valid · ${errorCount} errors`}
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Switch
              id="show-errors-only"
              checked={showErrorsOnly}
              onCheckedChange={onShowErrorsOnlyChange}
            />
            <Label htmlFor="show-errors-only" className="text-xs">
              {t`Show errors only`}
            </Label>
          </div>
        </div>
      </div>

      <p className="text-muted-foreground shrink-0 text-xs">
        {t`Click a cell to edit. Use the actions column to duplicate or remove a row. Empty cells inherit preset or default settings.`}
      </p>
      <EditableDataGrid
        fitContent
        className="min-h-0 flex-1"
        columns={gridColumns}
        rowCount={rows.length}
        rowActions={grid.rowActions}
        emptyMessage={
          showErrorsOnly
            ? t`No rows with errors.`
            : t`No rows yet. Upload a CSV or add a row.`
        }
        footer={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (showErrorsOnly) onShowErrorsOnlyChange(false);
              onAddRows(1);
            }}
            icon={<Plus className="h-4 w-4" />}
            text={t`Add row`}
          />
        }
        getCellValue={grid.getCellValue}
        onCellChange={grid.onCellChange}
        getCellSeverity={grid.getCellSeverity}
        getCellHint={grid.getCellHint}
        getBooleanDefault={grid.getBooleanDefault}
        isCellInherited={grid.isCellInherited}
        statusLabel={grid.statusLabel}
        statusTone={grid.statusTone}
        structKey={structKey}
        rowInvalidation={rowInvalidation}
      />
    </div>
  );
}
