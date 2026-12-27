import "server-only";

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_MAGIC = [0xff, 0xd8, 0xff];
const GIF_MAGIC = [0x47, 0x49, 0x46, 0x38];
const WEBP_RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP_ID = [0x57, 0x45, 0x42, 0x50];
const ICO_MAGIC = [0x00, 0x00, 0x01, 0x00];
const BMP_MAGIC = [0x42, 0x4d]; // "BM"
const TIFF_LE = [0x49, 0x49, 0x2a, 0x00];
const TIFF_BE = [0x4d, 0x4d, 0x00, 0x2a];
const PHOTOSHOP_MAGIC = [0x38, 0x42, 0x50, 0x53]; // "8BPS"
const FTYP = [0x66, 0x74, 0x79, 0x70]; // "ftyp" at offset 4
const HEIC_BRANDS = new Set([
  "heic",
  "heix",
  "hevc",
  "hevx",
  "heim",
  "heis",
  "hevm",
  "hevs",
]);
const HEIF_BRANDS = new Set(["mif1", "msf1"]);

export type DetectedImageType =
  | "png"
  | "jpeg"
  | "gif"
  | "webp"
  | "ico"
  | "svg"
  | "bmp"
  | "tiff"
  | "heic"
  | "heif"
  | "photoshop"
  | "eps";

export const MIME_BY_IMAGE_TYPE: Record<DetectedImageType, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  ico: "image/x-icon",
  svg: "image/svg+xml",
  bmp: "image/bmp",
  tiff: "image/tiff",
  heic: "image/heic",
  heif: "image/heif",
  photoshop: "image/vnd.adobe.photoshop",
  eps: "image/x-eps",
};

export function startsWith(
  bytes: Uint8Array,
  magic: number[],
  offset = 0,
): boolean {
  if (bytes.length < offset + magic.length) return false;
  for (let i = 0; i < magic.length; i++) {
    if (bytes[offset + i] !== magic[i]) return false;
  }
  return true;
}

export function detectImageType(bytes: Uint8Array): DetectedImageType | null {
  if (startsWith(bytes, PNG_MAGIC)) return "png";
  if (startsWith(bytes, JPEG_MAGIC)) return "jpeg";
  if (
    bytes.length >= 6 &&
    startsWith(bytes, GIF_MAGIC) &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return "gif";
  }
  if (
    bytes.length >= 12 &&
    startsWith(bytes, WEBP_RIFF) &&
    startsWith(bytes, WEBP_ID, 8)
  ) {
    return "webp";
  }
  if (startsWith(bytes, ICO_MAGIC)) return "ico";
  if (startsWith(bytes, BMP_MAGIC)) return "bmp";
  if (startsWith(bytes, TIFF_LE) || startsWith(bytes, TIFF_BE)) return "tiff";
  if (startsWith(bytes, PHOTOSHOP_MAGIC)) return "photoshop";
  if (startsWith(bytes, FTYP, 4)) {
    const brand = new TextDecoder("latin1").decode(bytes.subarray(8, 12));
    if (HEIC_BRANDS.has(brand)) return "heic";
    if (HEIF_BRANDS.has(brand)) return "heif";
    return null;
  }
  const head = new TextDecoder("latin1").decode(
    bytes.subarray(0, Math.min(bytes.length, 16)),
  );
  if (head.startsWith("%!PS")) return "eps";
  const sample = new TextDecoder().decode(
    bytes.subarray(0, Math.min(bytes.length, 4096)),
  );
  if (/^(?:\uFEFF)?\s*(?:<\?xml[^>]*>\s*)?<svg[\s/>]/i.test(sample)) {
    return "svg";
  }
  return null;
}
