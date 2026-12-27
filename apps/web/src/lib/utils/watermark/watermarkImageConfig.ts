import {
  WATERMARK_IMAGE_SCALE_MAX,
  WATERMARK_IMAGE_SCALE_MIN,
  WATERMARK_MAX_DIMENSION,
  type WatermarkImageConfig,
} from "@/features/links/shared/utils/linkUtils";
import {
  MAX_IMAGE_DIMENSION,
  MAX_IMAGE_PIXELS,
} from "@/lib/utils/file/imageLimits";

import "server-only";

import { readCappedBytes } from "@/lib/api/bodyLimit";
import { isHostedImageUrl } from "@/lib/storage/hostedImageUrl";

export interface CanonicalizedWatermarkImage {
  dataUrl: string;
  width: number;
  height: number;
  scale: number;
}

const MAX_IMAGE_URL_LENGTH = 2048;

const MAX_INPUT_DATA_URL_LENGTH = 2 * 1024 * 1024;
const MAX_WATERMARK_IMAGE_PIXELS = MAX_IMAGE_PIXELS;

const MAX_WATERMARK_SIZE = MAX_IMAGE_DIMENSION;

function decodeImageDataUrl(dataUrl: string): Uint8Array | null {
  const comma = dataUrl.indexOf(",");
  if (comma === -1) return null;
  try {
    return new Uint8Array(Buffer.from(dataUrl.slice(comma + 1), "base64"));
  } catch {
    return null;
  }
}

export function parseStoredWatermarkImage(
  value: unknown,
): WatermarkImageConfig | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;

  if (
    typeof v["url"] !== "string" ||
    v["url"]["startsWith"]("data:") ||
    !isHostedImageUrl(v["url"]) ||
    v["url"]["length"] > MAX_IMAGE_URL_LENGTH
  ) {
    return null;
  }

  const width = Number(v["width"]);
  const height = Number(v["height"]);
  if (
    !Number.isInteger(width) ||
    width <= 0 ||
    !Number.isInteger(height) ||
    height <= 0
  ) {
    return null;
  }

  const scale = Number(v["scale"]);
  if (!Number.isFinite(scale) || scale <= 0) return null;

  return {
    url: v["url"],
    width,
    height,
    scale: Math.min(
      WATERMARK_IMAGE_SCALE_MAX,
      Math.max(WATERMARK_IMAGE_SCALE_MIN, scale),
    ),
  };
}

export async function canonicalizeWatermarkImage(
  dataUrl: string,
  scale = 0.2,
): Promise<CanonicalizedWatermarkImage> {
  if (
    typeof dataUrl !== "string" ||
    dataUrl.length > MAX_INPUT_DATA_URL_LENGTH
  ) {
    throw new Error("Watermark image is too large");
  }

  const bytes = decodeImageDataUrl(dataUrl);
  if (!bytes) {
    throw new Error("Invalid image data");
  }

  const sharp = (await import("sharp")).default;
  const sharpOptions = { limitInputPixels: MAX_WATERMARK_IMAGE_PIXELS };
  const image = sharp(bytes, sharpOptions);

  const metadata = await image.metadata();
  const width = metadata.width;
  const height = metadata.height;
  if (
    width <= 0 ||
    height <= 0 ||
    width > MAX_WATERMARK_SIZE ||
    height > MAX_WATERMARK_SIZE ||
    width * height > MAX_WATERMARK_IMAGE_PIXELS
  ) {
    throw new Error(
      `Invalid or oversized image dimensions (${width}x${height})`,
    );
  }

  let pipeline = image;
  if (Math.max(width, height) > WATERMARK_MAX_DIMENSION) {
    pipeline = pipeline.resize({
      width: width > height ? WATERMARK_MAX_DIMENSION : undefined,
      height: height >= width ? WATERMARK_MAX_DIMENSION : undefined,
      fit: "inside",
      withoutEnlargement: true,
    });
  }

  const png = await pipeline.png().toBuffer();
  const outMetadata = await sharp(png, sharpOptions).metadata();

  return {
    dataUrl: `data:image/png;base64,${png.toString("base64")}`,
    width: outMetadata.width,
    height: outMetadata.height,
    scale: Math.min(
      WATERMARK_IMAGE_SCALE_MAX,
      Math.max(WATERMARK_IMAGE_SCALE_MIN, scale),
    ),
  };
}

const MAX_FETCH_BYTES = 10_000_000;

export async function fetchWatermarkImageBytes(
  url: string,
): Promise<Uint8Array> {
  assertSafeWatermarkImageUrl(url);
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch watermark image (${response.status})`);
  }
  return readCappedBytes(
    response,
    MAX_FETCH_BYTES,
    "Watermark image exceeds size limit",
  );
}

function assertSafeWatermarkImageUrl(raw: string): void {
  if (!isHostedImageUrl(raw)) {
    throw new Error("Watermark image URL host is not allowed");
  }
}
