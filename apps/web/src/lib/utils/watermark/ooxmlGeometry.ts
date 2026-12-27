import {
  WATERMARK_IMAGE_SCALE_MAX,
  WATERMARK_IMAGE_SCALE_MIN,
  type WatermarkConfig,
} from "@/features/links/shared/utils/linkUtils";

import {
  computeWatermarkLayout,
  createStandardHelvetica,
  getEffectiveFontSize,
  measureWatermark,
  resolveLogoBox,
} from "./watermarkCore";

const EMU_PER_INCH = 914400;
export const EMU_PER_POINT = EMU_PER_INCH / 72;
export const TWIPS_PER_POINT = 20;

/** Absolute placement in points from top-left (y-down). */
export interface OoxmlPlacement {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Degrees, viewer convention (positive = CCW). */
  rotationDeg: number;
  opacity: number;
  color: string;
  fontSizePt: number;
}

export interface OoxmlWatermarkLayout {
  texts: OoxmlPlacement[];
  images: OoxmlPlacement[];
}

/** OOXML placements in points (top-left origin, y-down). Flips PDF y-up layout. */
export function computeOoxmlWatermarkLayout(options: {
  config: WatermarkConfig;
  viewerText: string;
  pageWidthPt: number;
  pageHeightPt: number;
}): OoxmlWatermarkLayout {
  const { config, viewerText, pageWidthPt, pageHeightPt } = options;

  const hasText = viewerText.trim().length > 0;
  const logoBox = resolveLogoBox(
    config.image,
    pageWidthPt,
    pageHeightPt,
    WATERMARK_IMAGE_SCALE_MIN,
    WATERMARK_IMAGE_SCALE_MAX,
  );

  const fontSizePt = getEffectiveFontSize(
    Math.min(pageWidthPt, pageHeightPt),
    config.fontSize,
  );
  const textMetrics = hasText
    ? measureWatermark(createStandardHelvetica(), viewerText, fontSizePt)
    : null;

  const layout = computeWatermarkLayout({
    pageWidth: pageWidthPt,
    pageHeight: pageHeightPt,
    isTiled: config.isTiled,
    position: config.position,
    rotation: config.rotation,
    text: textMetrics
      ? {
          width: textMetrics.textWidth,
          ascent: textMetrics.textAscent,
          descent: textMetrics.textDescent,
          fontSize: fontSizePt,
        }
      : null,
    image: logoBox ? { width: logoBox.width, height: logoBox.height } : null,
  });

  const rotationDeg = config.rotation || 0;

  const texts: OoxmlPlacement[] = layout.texts.map((t) => {
    const ascent = textMetrics?.textAscent ?? 0;
    const descent = textMetrics?.textDescent ?? 0;
    return {
      x: t.x,
      y: pageHeightPt - (t.y + ascent),
      width: textMetrics?.textWidth ?? 0,
      height: ascent + descent,
      rotationDeg,
      opacity: config.opacity,
      color: config.color,
      fontSizePt,
    };
  });

  const images: OoxmlPlacement[] = layout.images.map((img) => ({
    x: img.x,
    y: pageHeightPt - img.y,
    width: img.width,
    height: img.height,
    rotationDeg,
    opacity: config.opacity,
    color: config.color,
    fontSizePt,
  }));

  return { texts, images };
}
