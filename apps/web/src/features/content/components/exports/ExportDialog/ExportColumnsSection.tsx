"use client";

import { Trans } from "@lingui/react/macro";

import { Checkbox } from "@hvelv/ui/components/checkbox";
import { AlertCircle } from "@hvelv/ui/components/icons";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@hvelv/ui/components/select";

import type { ColMode } from "@/features/content/shared/exports/exportColumns.ts";

import type { ColCatalog } from "./types";

interface ExportColumnsSectionProps<T extends string> {
  colMode: ColMode;
  onColModeChange: (mode: ColMode) => void;
  colModeLabels: Record<ColMode, string>;
  columns: ColCatalog<T>;
  selected: Set<T>;
  onToggleCol: (col: T) => void;
  colError: boolean;
}

export function ExportColumnsSection<T extends string>({
  colMode,
  onColModeChange,
  colModeLabels,
  columns: catalog,
  selected,
  onToggleCol,
  colError,
}: ExportColumnsSectionProps<T>) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h3
          id="export-columns-heading"
          className="text-foreground text-sm font-medium"
        >
          <Trans>Columns</Trans>
        </h3>
        <Select
          value={colMode}
          onValueChange={(v) => onColModeChange(v as ColMode)}
        >
          <SelectTrigger
            aria-labelledby="export-columns-heading"
            className="w-28"
          >
            <SelectValue>{colModeLabels[colMode]}</SelectValue>
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="default">{colModeLabels.default}</SelectItem>
            <SelectItem value="all">{colModeLabels.all}</SelectItem>
            <SelectItem value="custom">{colModeLabels.custom}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {colMode === "custom" ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
            {catalog.all.map((col) => {
              const id = `export-col-${col}`;
              return (
                <label
                  key={col}
                  htmlFor={id}
                  className="flex cursor-pointer items-start gap-2 py-0.5"
                >
                  <Checkbox
                    id={id}
                    checked={selected.has(col)}
                    onCheckedChange={() => onToggleCol(col)}
                    className="mt-0.5"
                  />
                  <span className="text-foreground text-xs leading-snug">
                    {catalog.labels[col]}
                  </span>
                </label>
              );
            })}
          </div>
          {colError || selected.size === 0 ? (
            <p
              role="alert"
              className="text-destructive flex items-center gap-1.5 text-xs"
            >
              <AlertCircle className="size-3 shrink-0" />
              <Trans>Please select at least one column.</Trans>
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
