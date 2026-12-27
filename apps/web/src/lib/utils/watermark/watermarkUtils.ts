import { dateTimeFormat } from "@hvelv/shared/lib/intlDateTimeFormat";

export function safeTemplateReplace(
  template: string,
  data: Partial<WatermarkViewerStamp>,
): string {
  const variableMap: Record<string, keyof WatermarkViewerStamp> = {
    email: "email",
    date: "date",
    time: "time",
    link: "link",
    company: "company",
    device: "device",
    expiry: "expiry",
    sessionId: "sessionId",
    geo: "geo",
    ip: "ipAddress",
    ipAddress: "ipAddress",
  };

  let result = template;

  for (const [templateKey, dataKey] of Object.entries(variableMap)) {
    const regex = new RegExp(`{{\\s*${templateKey}\\s*}}`, "gi");
    // Function replacer stops `$&`/`$'`/`$1` in values being read as patterns; unresolved known
    // placeholders blank out — never burn a literal `{{email}}` into a customer's document.
    result = result.replace(regex, () =>
      data[dataKey] !== undefined && data[dataKey] !== null
        ? String(data[dataKey])
        : "",
    );
  }

  return result;
}

const pad2 = (n: number): string => (n < 10 ? `0${n}` : String(n));

function formatUtc(date: Date): { date: string; time: string } {
  return {
    date: `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`,
    time: `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())} UTC`,
  };
}

function formatInTimeZone(
  date: Date,
  timeZone: string,
): { date: string; time: string } {
  const formatter = dateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts: Record<string, string> = {};
  for (const part of formatter.formatToParts(date))
    parts[part.type] = part.value;

  const hour = parts["hour"] === "24" ? "00" : parts["hour"];
  const zone = formatter.resolvedOptions().timeZone;

  return {
    date: `${parts["year"]}-${parts["month"]}-${parts["day"]}`,
    time: `${hour}:${parts["minute"]}:${parts["second"]} ${zone}`,
  };
}

export function formatWatermarkDateTime(
  date: Date,
  timeZone: string = "UTC",
): { date: string; time: string } {
  if (timeZone === "UTC") {
    return formatUtc(date);
  }
  try {
    return formatInTimeZone(date, timeZone);
  } catch {
    return formatUtc(date);
  }
}

export interface WatermarkViewerStamp {
  email?: string | null | undefined;
  date: string;
  time: string;
  link?: string | null | undefined;
  ipAddress?: string | null | undefined;
  company?: string | null | undefined;
  device?: string | null | undefined;
  expiry?: string | null | undefined;
  sessionId?: string | null | undefined;
  geo?: string | null | undefined;
}

export interface WatermarkStampOptions {
  email?: string | null | undefined;
  link?: string | null | undefined;
  ipAddress?: string | null | undefined;
  company?: string | null | undefined;
  device?: string | null | undefined;
  expiry?: string | null | undefined;
  sessionId?: string | null | undefined;
  geo?: string | null | undefined;
  timeZone?: string | undefined;
}

export function createWatermarkData(
  options: WatermarkStampOptions,
): WatermarkViewerStamp {
  const now = new Date();
  const { date, time } = formatWatermarkDateTime(now, options.timeZone);
  return {
    email: options.email,
    date,
    time,
    link: options.link,
    ipAddress: options.ipAddress,
    company: options.company,
    device: options.device,
    expiry: options.expiry,
    sessionId: options.sessionId,
    geo: options.geo,
  };
}

export const hexToRgb = (
  hex: string,
): { r: number; g: number; b: number } | null => {
  const cleanHex = hex.trim().replace(/^#/, "");

  if (!/^[\da-fA-F]{6}$/.test(cleanHex)) {
    return null;
  }

  const r = parseInt(cleanHex.slice(0, 2), 16) / 255;
  const g = parseInt(cleanHex.slice(2, 4), 16) / 255;
  const b = parseInt(cleanHex.slice(4, 6), 16) / 255;

  return { r, g, b };
};

export const fileNameWithPdfExt = (filename?: string): string => {
  if (!filename) {
    return "document.pdf";
  }

  const nameWithoutExt = filename.replace(/\.[^/.]+$/, "");
  return `${nameWithoutExt}.pdf`;
};

/** Input formats watermarkImage re-encodes 1:1; everything else becomes PNG. */
export type WatermarkImageOutputFormat =
  "jpeg" | "png" | "webp" | "gif" | "tiff";

/** The encoder watermarkImage picks for a source format (Sharp's `metadata.format`). */
export function watermarkImageOutputFormat(
  format: string | null | undefined,
): WatermarkImageOutputFormat {
  switch (format) {
    case "jpeg":
    case "jpg":
      return "jpeg";
    case "webp":
      return "webp";
    case "gif":
      return "gif";
    case "tiff":
    case "tif":
      return "tiff";
    case "png":
    case null:
    case undefined:
    default:
      // Unknown/unsupported input (svg, avif, heic, …) is emitted as PNG.
      return "png";
  }
}

/** MIME of the bytes watermarkImage emits: the source MIME may describe the
 *  input, never the re-encoded output. */
export function watermarkImageContentType(
  format: string | null | undefined,
): string {
  const output = watermarkImageOutputFormat(format);
  return output === "jpeg" ? "image/jpeg" : `image/${output}`;
}

/** A template can resolve to nothing: every renderer must fail instead of
 *  returning the source bytes untouched. Shared by the PDF and image paths. */
export function assertWatermarkContent(text: string, hasImage: boolean): void {
  if (text.trim().length === 0 && !hasImage) {
    throw new Error("Watermark text resolved to empty");
  }
}

/** Rasterizing a watermark overlay at source resolution would allocate
 *  hundreds of MB for a 50 MP image; the stamp is mostly transparent. */
export const MAX_OVERLAY_RASTER_DIMENSION = 4096;

/** Raster scale for a width×height overlay: capped, never upscaled. */
export function overlayRasterScale(width: number, height: number): number {
  const longestSide = Math.max(width, height);
  return longestSide > MAX_OVERLAY_RASTER_DIMENSION
    ? MAX_OVERLAY_RASTER_DIMENSION / longestSide
    : 1;
}

/** Visible page rect in unrotated user space. `getCropBox` is normalized
 *  bounds (x/y origin + width/height extents), not opposite corners. */
export function cropRectOf(
  box: { x: number; y: number; width: number; height: number },
  fallback: { width: number; height: number },
): { originX: number; originY: number; width: number; height: number } {
  if (!(box.width > 0) || !(box.height > 0)) {
    return {
      originX: 0,
      originY: 0,
      width: fallback.width,
      height: fallback.height,
    };
  }
  return {
    originX: box.x,
    originY: box.y,
    width: box.width,
    height: box.height,
  };
}

/** Where to draw a display-oriented overlay on an unrotated page. The overlay
 *  is laid out in the viewer's orientation (rotated page dimensions), so the
 *  page's /Rotate must be undone around the matching corner. */
export function overlayPlacementForRotation(input: {
  rotation: number;
  originX: number;
  originY: number;
  width: number;
  height: number;
}): { x: number; y: number; rotate: number | undefined } {
  const { originX, originY, width, height } = input;
  switch (((input.rotation % 360) + 360) % 360) {
    case 90:
      return { x: originX + width, y: originY, rotate: 90 };
    case 180:
      return { x: originX + width, y: originY + height, rotate: 180 };
    case 270:
      return { x: originX, y: originY + height, rotate: -90 };
    default:
      return { x: originX, y: originY, rotate: undefined };
  }
}
