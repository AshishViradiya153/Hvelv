import type { MessageDescriptor } from "@lingui/core";

export type PageTimePoint = {
  page: string;
  seconds: number;
};

export type PageTimeViewer = {
  name: string | MessageDescriptor;
  email: string;
  avatarUrl?: string | undefined;
};

export interface PageTimeChartProps {
  points?: PageTimePoint[] | undefined;
  viewer?: PageTimeViewer | undefined;
  chartHeightPx?: number | undefined;
  animationMs?: number | undefined;
  fullHeight?: boolean | undefined;
  className?: string | undefined;
}

export type HoverState = {
  index: number;
  x: number;
  y: number;
} | null;

export type AsciiCanvasLayout = {
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
  padX: number;
  padY: number;
  plotX: number;
  plotY: number;
  plotW: number;
  plotH: number;
  barW: number;
  gap: number;
};
