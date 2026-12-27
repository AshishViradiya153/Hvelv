"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { nanoid } from "nanoid";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import {
  emptyBulkLinkCsvRow,
  MAX_BULK_LINK_ROWS,
  type BulkLinkCsvRow,
} from "@hvelv/shared/lib/parseLinkCsv";

import type { LinkPresetDetails } from "@/features/content/server";
import {
  applyCellUpdate,
  defaultLinkPreset,
  nextSourceRowNumber,
  rowFromCsv,
  type BulkStep,
  type CreatedLink,
  type DraftRow,
  type FailedRow,
} from "@/features/links/shared/bulk/bulkCreateLinkMapper.ts";
import {
  dirtyValidationRows,
  rowSummary,
  validateRows,
  validateRowsIncremental,
} from "@/features/links/shared/bulk/bulkCreateLinkValidate.ts";
import { csvColumnsForResource } from "@/features/links/shared/core/linkCreateContext.ts";
import {
  syncEmailAccessCells,
  syncManageCells,
} from "@/features/links/shared/status/emailAccessCoupling.ts";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { getLinkPreset } from "@/lib/actions/linkPreset";

export interface BulkLinksOptions {
  organizationId: string;
  isDataroom: boolean;
  documentDownloadOnly?: boolean | undefined;
  documentType?: string | null | undefined;
  fileRequestMode?: boolean | undefined;
}

export function useBulkLinks(options: BulkLinksOptions) {
  const { i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const timeZone = useResolvedTimezone();
  const [step, setStep] = useState<BulkStep>("defaults");
  const [presetId, setPresetId] = useState("");

  const makeDefaultPreset = useCallback(
    () =>
      defaultLinkPreset(
        {
          documentDownloadOnly: options.documentDownloadOnly,
        },
        tr,
      ),
    [options.documentDownloadOnly, tr],
  );

  const [preset, setPreset] = useState<LinkPresetDetails>(makeDefaultPreset);
  const [rows, setRows] = useState<DraftRow[]>([]);
  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);
  const [showErrorsOnly, setShowErrorsOnly] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [results, setResults] = useState<{
    created: CreatedLink[];
    failed: FailedRow[];
  } | null>(null);
  const [rowInvalidation, setRowInvalidation] = useState<{
    gen: number;
    rowIds: string[];
  }>({ gen: 0, rowIds: [] });
  const presetRequestRef = useRef(0);

  const bumpRowInvalidation = useCallback((rowIds: string[]) => {
    if (rowIds.length === 0) return;
    setRowInvalidation((prev) => ({ gen: prev.gen + 1, rowIds }));
  }, []);

  const columns = useMemo(
    () =>
      csvColumnsForResource({
        isDataroom: options.isDataroom,
        documentType: options.documentType,
        documentDownloadOnly: options.documentDownloadOnly,
        fileRequestMode: options.fileRequestMode,
      }),
    [
      options.isDataroom,
      options.documentType,
      options.documentDownloadOnly,
      options.fileRequestMode,
    ],
  );

  const lockUploaderEmail = Boolean(
    options.fileRequestMode ||
    (options.isDataroom && preset.viewerUploadEnabled),
  );

  const validateOptions = useMemo(
    () => ({
      translate: tr,
      isDataroom: options.isDataroom,
      documentType: options.documentType,
      documentDownloadOnly: options.documentDownloadOnly,
      fileRequestMode: options.fileRequestMode,
      lockUploaderEmail,
      timeZone,
    }),
    [
      tr,
      timeZone,
      options.isDataroom,
      options.documentType,
      options.documentDownloadOnly,
      options.fileRequestMode,
      lockUploaderEmail,
    ],
  );

  const revalidate = useCallback(
    (draftRows: Array<Pick<DraftRow, "id" | "sourceRowNumber" | "cells">>) => {
      return validateRows(draftRows, validateOptions);
    },
    [validateOptions],
  );

  const setRowsFromCsv = useCallback(
    (csvRows: BulkLinkCsvRow[]) => {
      const draft = csvRows.map((cells, sourceRowNumber) => ({
        id: nanoid(),
        sourceRowNumber,
        cells: syncEmailAccessCells(syncManageCells(cells), undefined, {
          lockUploaderEmail,
        }),
      }));
      setRows(revalidate(draft));
      setShowErrorsOnly(false);
      setIsDirty(false);
    },
    [lockUploaderEmail, revalidate],
  );

  const startEmpty = useCallback(() => {
    setShowErrorsOnly(false);
    setIsDirty(false);
    setRows(
      revalidate([
        { id: nanoid(), sourceRowNumber: 0, cells: emptyBulkLinkCsvRow() },
      ]),
    );
    setStep("review");
  }, [revalidate]);

  const updateCell = useCallback(
    (rowId: string, column: keyof BulkLinkCsvRow, value: string) => {
      const prev = rowsRef.current;
      const changedIndex = prev.findIndex((row) => row.id === rowId);
      if (changedIndex < 0) return;

      const draft = prev.map((row) => {
        if (row.id !== rowId) return row;
        return {
          ...row,
          cells: applyCellUpdate(row.cells, column, value, {
            lockUploaderEmail,
          }),
        };
      });
      const next = validateRowsIncremental(
        prev,
        draft,
        changedIndex,
        column,
        validateOptions,
      );
      bumpRowInvalidation(dirtyValidationRows(prev, next));
      setRows(next);
      setIsDirty(true);
    },
    [bumpRowInvalidation, lockUploaderEmail, validateOptions],
  );

  const addRows = useCallback(
    (count = 1) => {
      setRows((prev) => {
        const room = MAX_BULK_LINK_ROWS - prev.length;
        if (room <= 0) return prev;
        let sourceRowNumber = nextSourceRowNumber(prev);
        const additions = Array.from({ length: Math.min(count, room) }, () => ({
          id: nanoid(),
          sourceRowNumber: sourceRowNumber++,
          cells: emptyBulkLinkCsvRow(),
        }));
        return revalidate([...prev, ...additions]);
      });
      setIsDirty(true);
    },
    [revalidate],
  );

  const deleteRows = useCallback(
    (rowIds: Set<string>) => {
      setRows((prev) => revalidate(prev.filter((r) => !rowIds.has(r.id))));
      setIsDirty(true);
    },
    [revalidate],
  );

  const duplicateRow = useCallback(
    (rowId: string) => {
      setRows((prev) => {
        const source = prev.find((r) => r.id === rowId);
        if (!source || prev.length >= MAX_BULK_LINK_ROWS) return prev;
        return revalidate([
          ...prev,
          {
            id: nanoid(),
            sourceRowNumber: nextSourceRowNumber(prev),
            cells: syncEmailAccessCells(
              syncManageCells({ ...source.cells }),
              undefined,
              { lockUploaderEmail },
            ),
          },
        ]);
      });
      setIsDirty(true);
    },
    [lockUploaderEmail, revalidate],
  );

  const summary = useMemo(() => rowSummary(rows), [rows]);

  const visibleRows = useMemo(() => {
    if (!showErrorsOnly) return rows;
    return rows.filter((r) => r.validation.status === "error");
  }, [rows, showErrorsOnly]);

  // The grid renders visibleRows, so translate changed row ids into that
  // index space (full-array indices repaint the wrong row when filtering).
  const visibleInvalidation = useMemo(() => {
    const indexById = new Map(visibleRows.map((row, index) => [row.id, index]));
    return {
      gen: rowInvalidation.gen,
      rows: rowInvalidation.rowIds
        .map((id) => indexById.get(id))
        .filter((index): index is number => index !== undefined),
    };
  }, [rowInvalidation, visibleRows]);

  const validRows = useMemo(() => {
    const inputs = [];
    for (const row of rows) {
      if (row.validation.status === "valid") {
        inputs.push(rowFromCsv(row.cells, row.sourceRowNumber, timeZone));
      }
    }
    return inputs;
  }, [rows, timeZone]);

  const selectPreset = useCallback(
    async (id: string): Promise<boolean> => {
      setPresetId(id);
      if (!id) {
        setPreset(makeDefaultPreset());
        return true;
      }
      const requestId = ++presetRequestRef.current;
      const result = await getLinkPreset({
        linkPresetId: id,
        organizationId: options.organizationId,
      });
      if (requestId !== presetRequestRef.current) return false;
      if (result.success && result.data) {
        setPreset(result.data);
        return true;
      }
      // Deleted/inaccessible preset: fall back to defaults.
      if (presetRequestRef.current === requestId) {
        setPresetId("");
        setPreset(makeDefaultPreset());
      }
      return false;
    },
    [makeDefaultPreset, options.organizationId],
  );

  const clearRows = useCallback(() => {
    setRows([]);
    setShowErrorsOnly(false);
    setIsDirty(false);
  }, []);

  const reset = useCallback(() => {
    setStep("defaults");
    setPresetId("");
    setPreset(makeDefaultPreset());
    setRows([]);
    setShowErrorsOnly(false);
    setIsDirty(false);
    setResults(null);
  }, [makeDefaultPreset]);

  return {
    step,
    setStep,
    presetId,
    preset,
    rows,
    visibleRows,
    columns,
    showErrorsOnly,
    setShowErrorsOnly,
    isDirty,
    setIsDirty,
    results,
    setResults,
    summary,
    validRows,
    setRowsFromCsv,
    startEmpty,
    updateCell,
    addRows,
    deleteRows,
    duplicateRow,
    clearRows,
    selectPreset,
    reset,
    rowInvalidation: visibleInvalidation,
  };
}
