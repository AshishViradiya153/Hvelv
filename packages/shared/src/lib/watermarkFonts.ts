/** Allowed watermark font families (single source of truth). */
export const WATERMARK_FONT_FAMILIES = [
  "helvetica",
  "liberation-sans",
  "liberation-sans-bold",
  "liberation-sans-italic",
  "liberation-sans-bold-italic",
] as const;

export type WatermarkFontFamily = (typeof WATERMARK_FONT_FAMILIES)[number];

export const WATERMARK_APPLY_ON_VALUES = ["both", "view", "download"] as const;
export type WatermarkApplyOn = (typeof WATERMARK_APPLY_ON_VALUES)[number];
