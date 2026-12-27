"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useLingui } from "@lingui/react/macro";

import type { BulkLinkCsvColumn } from "@hvelv/shared/lib/parseLinkCsv";

import type { DraftRow } from "@/features/links/shared/bulk/bulkCreateLinkMapper.ts";

interface BulkGridStore {
  rows: DraftRow[];
  boolDefaults: Partial<Record<BulkLinkCsvColumn, boolean>>;
  onCellUpdate: (
    rowId: string,
    column: BulkLinkCsvColumn,
    value: string,
  ) => void;
  onDuplicateRow: (rowId: string) => void;
  onDeleteRows: (ids: Set<string>) => void;
}

export function useBulkGridStore(store: BulkGridStore) {
  const { t } = useLingui();
  const storeRef = useRef(store);
  useEffect(() => {
    storeRef.current = store;
  });

  const rowAt = (row: number) => storeRef.current.rows[row];

  const rowActions = useMemo(
    () => ({
      onDuplicate: (row: number) => {
        const r = rowAt(row);
        if (r) storeRef.current.onDuplicateRow(r.id);
      },
      onRemove: (row: number) => {
        const r = rowAt(row);
        if (r) storeRef.current.onDeleteRows(new Set([r.id]));
      },
      duplicateLabel: t`Duplicate row`,
      removeLabel: t`Remove row`,
    }),
    [t],
  );

  const getCellValue = useCallback(
    (row: number, colId: string) =>
      rowAt(row)?.cells[colId as BulkLinkCsvColumn] ?? "",
    [],
  );

  const onCellChange = useCallback(
    (row: number, colId: string, value: string) => {
      const r = rowAt(row);
      if (!r) return;
      storeRef.current.onCellUpdate(r.id, colId as BulkLinkCsvColumn, value);
    },
    [],
  );

  const getCellSeverity = useCallback((row: number, colId: string) => {
    const r = rowAt(row);
    if (!r) return undefined;
    if (r.validation.fieldErrors[colId as BulkLinkCsvColumn]) return "error";
    return undefined;
  }, []);

  const getBooleanDefault = useCallback(
    (_row: number, colId: string) =>
      storeRef.current.boolDefaults[colId as BulkLinkCsvColumn] ?? false,
    [],
  );

  const isCellInherited = useCallback((row: number, colId: string) => {
    const r = rowAt(row);
    if (!r) return true;
    return !r.cells[colId as BulkLinkCsvColumn].trim();
  }, []);

  const getCellHint = useCallback((row: number, colId: string) => {
    const r = rowAt(row);
    if (!r) return undefined;
    return r.validation.fieldErrors[colId as BulkLinkCsvColumn];
  }, []);

  const statusLabel = useCallback(
    (row: number) => {
      const r = rowAt(row);
      if (!r) return "";
      const { status, fieldErrors } = r.validation;

      switch (status) {
        case "valid":
          return t`Valid`;
        case "error": {
          const reason = Object.values(fieldErrors).find(Boolean);
          return reason ? t`Error - ${reason}` : t`Error`;
        }
        case "empty":
          return t`Empty`;
      }
    },
    [t],
  );

  const statusTone = useCallback((row: number) => {
    const r = rowAt(row);
    if (!r) return undefined;
    switch (r.validation.status) {
      case "error":
        return "error" as const;
      case "valid":
        return "success" as const;
      case "empty":
      default:
        return undefined;
    }
  }, []);

  return {
    rowActions,
    getCellValue,
    onCellChange,
    getCellSeverity,
    getCellHint,
    getBooleanDefault,
    isCellInherited,
    statusLabel,
    statusTone,
  };
}
