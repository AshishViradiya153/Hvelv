export const CSV_SKELETON_COLUMN_COUNT = 6;
export const CSV_SKELETON_ROW_COUNT = 14;
export const ROW_HEIGHT_PRESETS = [
  { value: 28, label: "Compact" },
  { value: 34, label: "Default" },
  { value: 42, label: "Relaxed" },
  { value: 52, label: "Wide" },
] as const;
export const CSV_ROW_BATCH_SIZE = 500;
export const CSV_DEFAULT_ROW_HEIGHT = ROW_HEIGHT_PRESETS[1].value;
export const CSV_DEFAULT_FIRST_COL_WIDTH = 180;
export const CSV_DEFAULT_COL_WIDTH = 160;
export const CSV_MIN_COL_WIDTH = 60;
export const CSV_MAX_COL_AUTO_WIDTH = 640;
export const CSV_MAX_WRAP_LINES = 12;
export const CSV_PREVIEW_MAX_BYTES = 25 * 1024 * 1024;
export const CSV_PREVIEW_MAX_CHARS = 25_000_000;

export type RowHeight = (typeof ROW_HEIGHT_PRESETS)[number]["value"];
export type ColumnWidthMap = Record<number, number>;

export const EMPTY_HEADERS: string[] = [];
export const EMPTY_ROWS: string[][] = [];
