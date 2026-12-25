import type * as GlideDataGrid from "@glideapps/glide-data-grid";

export type GlideDataGridModule = typeof GlideDataGrid;
export type DataEditorRef = GlideDataGrid.DataEditorRef;
export type GridSelection = GlideDataGrid.GridSelection;

export type CsvCellLink = {
  href: string;
  label: string;
};
