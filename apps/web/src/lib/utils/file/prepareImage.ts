import "server-only";

import { MAX_IMAGE_PIXELS } from "@/lib/utils/file/imageLimits";
import {
  detectImageType,
  MIME_BY_IMAGE_TYPE,
  type DetectedImageType,
} from "@/lib/utils/file/imageSniff";

type StoredImageType = Exclude<DetectedImageType, "svg">;

export interface PreparedImage {
  bytes: Uint8Array;
  contentType: string;
  extension: string;
}

const EXTENSION: Record<StoredImageType, string> = {
  png: "png",
  jpeg: "jpg",
  gif: "gif",
  webp: "webp",
  ico: "ico",
  bmp: "bmp",
  tiff: "tif",
  heic: "heic",
  heif: "heif",
  photoshop: "psd",
  eps: "eps",
};

const SVG_RASTER_EDGE = 1024;

async function exceedsPixelCap(bytes: Uint8Array): Promise<boolean> {
  try {
    const sharp = (await import("sharp")).default;
    const { width = 0, height = 0 } = await sharp(bytes, {
      limitInputPixels: false,
    }).metadata();
    return width * height > MAX_IMAGE_PIXELS;
  } catch {
    return false;
  }
}

/** SVG is rasterized, never stored as markup; librsvg runs without script or network. */
async function rasterizeSvg(bytes: Uint8Array): Promise<Uint8Array | null> {
  const sharp = (await import("sharp")).default;
  try {
    const { width = 0, height = 0 } = await sharp(bytes).metadata();
    const longest = Math.max(width, height) || SVG_RASTER_EDGE;
    const density = Math.min(
      2400,
      Math.max(1, (72 * SVG_RASTER_EDGE) / longest),
    );
    return await sharp(bytes, { density })
      .resize({
        width: SVG_RASTER_EDGE,
        height: SVG_RASTER_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .png()
      .toBuffer();
  } catch {
    return null;
  }
}

export const SOCIAL_CARD_WIDTH = 1200;
export const SOCIAL_CARD_HEIGHT = 630;

/** Normalize to a true 1200x630 JPEG so emitted og:image dims are truthful. */
async function normalizeSocialCard(
  bytes: Uint8Array,
): Promise<PreparedImage | null> {
  try {
    const sharp = (await import("sharp")).default;
    const out = await sharp(bytes)
      .rotate()
      .resize({
        width: SOCIAL_CARD_WIDTH,
        height: SOCIAL_CARD_HEIGHT,
        fit: "cover",
        position: "centre",
      })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 85 })
      .toBuffer();
    return {
      bytes: out,
      contentType: MIME_BY_IMAGE_TYPE.jpeg,
      extension: EXTENSION.jpeg,
    };
  } catch {
    return null;
  }
}

/** Type comes from magic bytes, never the client's claim; null if not a usable image. */
export async function prepareImage(
  bytes: Uint8Array,
  options?: { socialCard?: boolean | undefined },
): Promise<PreparedImage | null> {
  const detected = detectImageType(bytes);
  if (!detected) return null;
  const socialCard = options?.socialCard === true;
  if (detected === "svg") {
    const png = await rasterizeSvg(bytes);
    if (!png) return null;
    if (socialCard) return normalizeSocialCard(png);
    return {
      bytes: png,
      contentType: MIME_BY_IMAGE_TYPE.png,
      extension: "png",
    };
  }
  if (socialCard) {
    // Unfurlers render jpeg/png/webp only; everything else 403s the card.
    if (detected !== "png" && detected !== "jpeg" && detected !== "webp") {
      return null;
    }
    if (await exceedsPixelCap(bytes)) return null;
    return normalizeSocialCard(bytes);
  }
  if (await exceedsPixelCap(bytes)) return null;
  return {
    bytes,
    contentType: MIME_BY_IMAGE_TYPE[detected],
    extension: EXTENSION[detected],
  };
}
