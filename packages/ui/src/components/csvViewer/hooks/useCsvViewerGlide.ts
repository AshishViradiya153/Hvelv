"use client";

import * as React from "react";

import { useGlideDataGrid } from "../../../hooks/useGlideDataGrid";
import type { CsvMatch } from "../../csvSearch";
import {
  createCellLinkResolver,
  createCsvCellSelection,
} from "../lib/csvViewerUtils";
import type {
  DataEditorRef,
  GlideDataGridModule,
  GridSelection,
} from "../types";

export function useCsvViewerGlide() {
  const { glide: loadedGlide, loadError } = useGlideDataGrid();
  const [glide, setGlide] = React.useState<GlideDataGridModule | null>(null);
  const [gridSelection, setGridSelection] =
    React.useState<GridSelection | null>(null);
  const gridRef = React.useRef<DataEditorRef | null>(null);
  const glideRef = React.useRef<GlideDataGridModule | null>(null);
  const [resolveCellLink] = React.useState(() => createCellLinkResolver());

  const onClearSel = React.useCallback(() => {
    const mod = glideRef.current;
    if (!mod) return;
    setGridSelection(mod.emptyGridSelection);
  }, []);

  const onGoToMatch = React.useCallback((match: CsvMatch) => {
    const module = glideRef.current;
    if (!module) return;

    setGridSelection(createCsvCellSelection(module, match.col, match.row));

    window.requestAnimationFrame(() => {
      gridRef.current?.scrollTo(match.col, match.row, "both");
    });
  }, []);

  React.useEffect(() => {
    if (!loadedGlide || glideRef.current) return;
    glideRef.current = loadedGlide;
    setGlide(loadedGlide);
    setGridSelection(loadedGlide.emptyGridSelection);
  }, [loadedGlide]);

  return {
    glide,
    loadError,
    gridRef,
    gridSelection,
    resolveCellLink,
    onClearSel,
    onGoToMatch,
    onGridSelectionChange: setGridSelection,
  };
}
