import {
  WATERMARK_APPLY_ON_VALUES,
  WATERMARK_FONT_FAMILIES,
  type WatermarkConfig,
} from "@/features/links/shared/utils/linkUtils";

import "server-only";

import { ApiError } from "@/lib/api/errors";

import { parseStoredWatermarkImage } from "./watermarkImageConfig";

interface LinkWithWatermark {
  enableWatermark: boolean | null;
  watermarkConfig?:
    | {
        watermarkConfig: unknown;
      }
    | null
    | undefined;
  watermarkConfigJson: unknown;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Keep -45° as 315°, not 0°. */
function normalizeAngle(value: number): number {
  return ((value % 360) + 360) % 360;
}

export function getWatermarkConfig(
  link: LinkWithWatermark,
): WatermarkConfig | null {
  if (!link.enableWatermark) {
    return null;
  }

  const watermarkConfigRaw =
    link.watermarkConfig?.watermarkConfig || link.watermarkConfigJson;

  if (!watermarkConfigRaw || typeof watermarkConfigRaw !== "object") {
    return null;
  }

  const config = watermarkConfigRaw as Partial<WatermarkConfig>;
  const text = typeof config.text === "string" ? config.text.trim() : "";
  const image = parseStoredWatermarkImage(config.image);
  if (!text && !image) {
    return null;
  }

  const fontFamily = WATERMARK_FONT_FAMILIES.includes(
    config.fontFamily as (typeof WATERMARK_FONT_FAMILIES)[number],
  )
    ? (config.fontFamily as (typeof WATERMARK_FONT_FAMILIES)[number])
    : "helvetica";

  const applyOn = WATERMARK_APPLY_ON_VALUES.includes(
    config.applyOn as (typeof WATERMARK_APPLY_ON_VALUES)[number],
  )
    ? (config.applyOn as (typeof WATERMARK_APPLY_ON_VALUES)[number])
    : "both";

  return {
    text,
    isTiled: typeof config.isTiled === "boolean" ? config.isTiled : false,
    position:
      typeof config.position === "string" && config.position
        ? config.position
        : "center",
    // Out-of-range values must not silently disable the mark: a font size of
    // 0 makes the tiling geometry NaN and draws nothing.
    rotation: normalizeAngle(
      typeof config.rotation === "number" && Number.isFinite(config.rotation)
        ? config.rotation
        : 45,
    ),
    color:
      typeof config.color === "string" && config.color
        ? config.color
        : "#000000",
    fontSize: clamp(
      typeof config.fontSize === "number" && Number.isFinite(config.fontSize)
        ? config.fontSize
        : 12,
      8,
      72,
    ),
    opacity: clamp(
      typeof config.opacity === "number" && Number.isFinite(config.opacity)
        ? config.opacity
        : 0.5,
      0,
      1,
    ),
    fontFamily,
    applyOn,
    ...(image ? { image } : {}),
  };
}

export function validateWatermarkConfig(
  link: LinkWithWatermark,
): WatermarkConfig {
  const config = getWatermarkConfig(link);
  if (!config) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid watermark configuration",
    });
  }
  return config;
}
