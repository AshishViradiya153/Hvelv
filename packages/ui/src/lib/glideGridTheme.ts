import type { Theme } from "@glideapps/glide-data-grid";

export type CellSeverity = "error" | "warning" | "success";

const GLIDE_GRID_FONT_FAMILY = "Inter, system-ui, sans-serif";

const GRID_CELL_FONT_SIZE_PX = 13;
const GRID_CELL_PADDING_X = 8;
const GRID_CELL_PADDING_PX = 3;
const GRID_LINE_HEIGHT = 1.4;
const GRID_HEADER_FONT_SIZE_PX = 13;

export interface GridCellLayoutMetrics {
  fontSize: number;
  lineHeight: number;
  horizontalPadding: number;
  verticalPadding: number;
  cellFont: string;
  headerMeasureFont: string;
}

export function getGridCellLayoutMetrics(
  scale: (value: number) => number,
): GridCellLayoutMetrics {
  const fontSize = scale(GRID_CELL_FONT_SIZE_PX);
  const cellHorizontalPadding = scale(GRID_CELL_PADDING_X);
  const cellVerticalPadding = Math.max(2, scale(GRID_CELL_PADDING_PX));

  return {
    fontSize,
    lineHeight: GRID_LINE_HEIGHT,
    horizontalPadding: cellHorizontalPadding * 2,
    verticalPadding: cellVerticalPadding * 2,
    cellFont: `${fontSize}px ${GLIDE_GRID_FONT_FAMILY}`,
    headerMeasureFont: `600 ${scale(GRID_HEADER_FONT_SIZE_PX)}px ${GLIDE_GRID_FONT_FAMILY}`,
  };
}

export function gridTheme(
  isDark: boolean,
  scale: (value: number) => number,
): Partial<Theme> {
  const layout = getGridCellLayoutMetrics(scale);

  return {
    accentColor: isDark ? "#4d8edb" : "#1269cf",
    accentLight: isDark ? "#4d8edb26" : "#e0ecf9",
    accentFg: "#ffffff",
    textDark: isDark ? "#e5e5e5" : "#171717",
    textMedium: isDark ? "#a3a3a3" : "#525252",
    textLight: isDark ? "#737373" : "#a3a3a3",
    textBubble: isDark ? "#f5f5f5" : "#171717",
    textHeader: isDark ? "#f5f5f5" : "#171717",
    textGroupHeader: isDark ? "#a3a3a3" : "#525252",
    textHeaderSelected: "#ffffff",
    bgIconHeader: isDark ? "#525252" : "#737373",
    fgIconHeader: "#ffffff",
    bgCell: isDark ? "#0a0a0a" : "#ffffff",
    bgCellMedium: isDark ? "#171717" : "#fafafa",
    bgHeader: isDark ? "#171717" : "#fafafa",
    bgHeaderHasFocus: isDark ? "#262626" : "#f5f5f5",
    bgHeaderHovered: isDark ? "#262626" : "#f5f5f5",
    bgBubble: isDark ? "#262626" : "#ededed",
    bgBubbleSelected: isDark ? "#171717" : "#ffffff",
    borderColor: isDark ? "#262626" : "#e5e5e5",
    horizontalBorderColor: isDark ? "#262626" : "#e5e5e5",
    drilldownBorder: "rgba(0, 0, 0, 0)",
    linkColor: isDark ? "#4d8edb" : "#1269cf",
    bubbleHeight: 20,
    bubblePadding: 6,
    bubbleMargin: 4,
    lineHeight: layout.lineHeight,
    checkboxMaxSize: 18,
    cellHorizontalPadding: layout.horizontalPadding / 2,
    cellVerticalPadding: layout.verticalPadding / 2,
    headerIconSize: scale(18),
    baseFontStyle: `${layout.fontSize}px`,
    headerFontStyle: `600 ${scale(GRID_HEADER_FONT_SIZE_PX)}px`,
    markerFontStyle: `${scale(11)}px`,
    fontFamily: GLIDE_GRID_FONT_FAMILY,
    editorFontSize: `${layout.fontSize}px`,
  };
}

export function severityTheme(
  isDark: boolean,
  severity: CellSeverity,
): Partial<Theme> {
  if (severity === "error") {
    return {
      bgCell: isDark ? "#450a0a" : "#fef2f2",
      bgCellMedium: isDark ? "#450a0a" : "#fef2f2",
    };
  }
  if (severity === "success") {
    return {
      bgCell: isDark ? "#052e16" : "#f0fdf4",
      bgCellMedium: isDark ? "#052e16" : "#f0fdf4",
    };
  }
  return {
    bgCell: isDark ? "#422006" : "#fffbeb",
    bgCellMedium: isDark ? "#422006" : "#fffbeb",
  };
}
