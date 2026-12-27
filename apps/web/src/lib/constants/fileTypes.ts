import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

export type FileCategory =
  | "pdf"
  | "sheet"
  | "docs"
  | "slides"
  | "cad"
  | "image"
  | "zip"
  | "video"
  | "audio"
  | "map"
  | "email";
/** Larger spreadsheets are download-only and skip client-side sheet-name extraction. */
export const MAX_SHEET_VIEW_BYTES = 20 * 1024 * 1024;
export const MAX_CAD_VIEW_BYTES = 50 * 1024 * 1024;
/** Large PDFs skip client-side page counting: buffering the whole file outweighs the count. */
/** Native processing cap: PDFs above this fail terminally at processing
 * (client page-count extraction uses the same cap). */
export const MAX_PDF_PROCESS_BYTES = 64 * 1024 * 1024;
/** Keep in sync with DocumentTypeIcon. */
export const FILE_CATEGORIES = [
  "pdf",
  "sheet",
  "docs",
  "slides",
  "cad",
  "image",
  "zip",
  "video",
  "audio",
  "map",
  "email",
] as const satisfies readonly FileCategory[];
const FILE_CATEGORY_SET = new Set<string>(FILE_CATEGORIES);
export function isFileCategory(value: string): value is FileCategory {
  return FILE_CATEGORY_SET.has(value);
}
/** External-URI documents (notion/link): no S3 file, plan-extension gate, or download path. */
const EXTERNAL_DOC_TYPES: ReadonlySet<string> = new Set(["notion", "link"]);
export function isExternalDocumentType(
  type: string | null | undefined,
): boolean {
  return EXTERNAL_DOC_TYPES.has(type ?? "");
}
export type DocumentIconCategory = FileCategory | "notion" | "link";
interface FileTypeEntry {
  mime: string;
  ext: string;
  category: FileCategory;
  viewerDownloadOnly?: boolean | undefined;
}
function ft(
  mime: string,
  ext: string,
  category: FileCategory,
  viewerDownloadOnly = false,
): FileTypeEntry {
  return { mime, ext, category, viewerDownloadOnly };
}
const FILE_TYPE_REGISTRY: readonly FileTypeEntry[] = [
  ft("application/pdf", "pdf", "pdf"),
  ft("application/msword", "doc", "docs"),
  ft(
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "docx",
    "docs",
  ),
  ft("application/vnd.oasis.opendocument.text", "odt", "docs"),
  ft("application/rtf", "rtf", "docs"),
  ft("text/rtf", "rtf", "docs"),
  ft("text/plain", "txt", "docs"),
  ft("text/html", "html", "docs", true),
  ft("application/xhtml+xml", "xhtml", "docs", true),
  ft("application/vnd.apple.pages", "pages", "docs", true),
  ft("application/vnd.wordperfect", "wpd", "docs", true),
  ft("application/xml", "xml", "docs", true),
  ft("text/xml", "xml", "docs", true),
  ft("application/vnd.adobe.indesign-idml-package", "idml", "docs", true),
  ft("application/x-indesign", "indd", "docs", true),
  ft("application/vnd.ms-excel", "xls", "sheet"),
  ft(
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "xlsx",
    "sheet",
  ),
  ft("application/vnd.ms-excel.sheet.macroEnabled.12", "xlsm", "sheet"),
  ft("text/csv", "csv", "sheet"),
  ft("text/tab-separated-values", "tsv", "sheet"),
  ft("application/vnd.oasis.opendocument.spreadsheet", "ods", "sheet"),
  ft("application/vnd.apple.numbers", "numbers", "sheet", true),
  ft("application/vnd.ms-powerpoint", "ppt", "slides"),
  ft(
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "pptx",
    "slides",
  ),
  ft("application/vnd.oasis.opendocument.presentation", "odp", "slides"),
  ft("application/vnd.apple.keynote", "key", "slides", true),
  ft(
    "application/vnd.oasis.opendocument.presentation-template",
    "otp",
    "slides",
    true,
  ),
  ft("image/vnd.dwg", "dwg", "cad"),
  ft("image/vnd.dxf", "dxf", "cad"),
  ft("model/obj", "obj", "cad", true),
  ft("model/stl", "stl", "cad", true),
  ft("application/sla", "stl", "cad", true),
  ft("image/png", "png", "image"),
  ft("image/jpeg", "jpeg", "image"),
  ft("image/jpg", "jpg", "image"),
  ft("image/bmp", "bmp", "image", true),
  ft("image/gif", "gif", "image", true),
  ft("image/webp", "webp", "image", true),
  ft("image/heic", "heic", "image", true),
  ft("image/heif", "heif", "image", true),
  ft("image/tiff", "tiff", "image", true),
  ft("image/svg+xml", "svg", "image", true),
  ft("image/vnd.adobe.photoshop", "psd", "image", true),
  ft("image/x-eps", "eps", "image", true),
  ft("image/x-adobe-dng", "dng", "image", true),
  ft("image/x-canon-cr2", "cr2", "image", true),
  ft("image/x-nikon-nef", "nef", "image", true),
  ft("image/x-sony-arw", "arw", "image", true),
  ft("application/illustrator", "ai", "image", true),
  ft("application/postscript", "ps", "image", true),
  ft("application/zip", "zip", "zip"),
  ft("application/x-zip-compressed", "zip", "zip"),
  ft("application/x-7z-compressed", "7z", "zip"),
  ft("application/x-rar-compressed", "rar", "zip"),
  ft("application/vnd.rar", "rar", "zip"),
  ft("application/x-tar", "tar", "zip"),
  ft("application/gzip", "gz", "zip"),
  ft("application/x-gzip", "gz", "zip"),
  ft("application/x-bzip2", "bz2", "zip"),
  ft("application/x-zipx", "zipx", "zip"),
  ft("video/mp4", "mp4", "video"),
  ft("video/quicktime", "mov", "video"),
  ft("video/x-msvideo", "avi", "video"),
  ft("video/webm", "webm", "video"),
  ft("video/ogg", "ogg", "video"),
  ft("video/3gpp", "3gp", "video"),
  ft("video/3gpp2", "3gpp2", "video"),
  ft("video/x-ms-asf", "asf", "video"),
  ft("video/x-dv", "dv", "video"),
  ft("video/mp2t", "ts", "video"),
  ft("video/x-m4v", "m4v", "video"),
  ft("video/x-matroska", "mkv", "video"),
  ft("video/matroska", "mkv", "video"),
  ft("video/mpeg", "mpg", "video"),
  ft("video/vnd.rn-realvideo", "rm", "video"),
  ft("video/dvd", "vob", "video"),
  ft("video/x-ms-wmv", "wmv", "video"),
  ft("video/x-flv", "flv", "video", true),
  ft("application/x-shockwave-flash", "swf", "video", true),
  ft("audio/aac", "aac", "audio", true),
  ft("audio/amr", "amr", "audio", true),
  ft("audio/basic", "au", "audio", true),
  ft("audio/vnd.rn-realaudio", "ra", "audio", true),
  ft("audio/aiff", "aiff", "audio"),
  ft("audio/x-aiff", "aiff", "audio"),
  ft("audio/flac", "flac", "audio"),
  ft("audio/x-flac", "flac", "audio"),
  ft("audio/mp4", "m4a", "audio"),
  ft("audio/x-m4a", "m4a", "audio"),
  ft("audio/mpeg", "mp3", "audio"),
  ft("audio/mp3", "mp3", "audio"),
  ft("audio/ogg", "ogg", "audio"),
  ft("audio/vorbis", "ogg", "audio"),
  ft("audio/wav", "wav", "audio"),
  ft("audio/x-wav", "wav", "audio"),
  ft("audio/wave", "wav", "audio"),
  ft("audio/x-ms-wma", "wma", "audio"),
  ft("application/vnd.google-earth.kml+xml", "kml", "map"),
  ft("application/vnd.google-earth.kmz", "kmz", "map"),
  ft("application/vnd.ms-outlook", "msg", "email"),
];
/** Extension → MIME aliases not covered by the registry's primary ext. */
const EXTENSION_ALIASES: Readonly<Record<string, string>> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  ogv: "video/ogg",
  "3gpp": "video/3gpp",
  m2t: "video/mp2t",
  m2ts: "video/mp2t",
  mts: "video/mp2t",
  mpg: "video/mpeg",
  aif: "audio/aiff",
  oga: "audio/ogg",
  htm: "text/html",
  tif: "image/tiff",
  swf: "application/x-shockwave-flash",
  stl: "model/stl",
};

export function normalizeMime(mime: string | null | undefined): string {
  if (!mime) return "";
  const candidate = mime.trim().toLowerCase().split(";")[0]?.trim() ?? "";
  if (
    !/^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/.test(candidate)
  ) {
    return "";
  }
  return candidate;
}
function buildMimeMaps() {
  const categoryMap = new Map<string, string>();
  const extensionMap = new Map<string, string>();
  const viewerDownloadOnly = new Set<string>();
  for (const {
    mime,
    ext,
    category,
    viewerDownloadOnly: dlOnly,
  } of FILE_TYPE_REGISTRY) {
    const normalized = normalizeMime(mime);
    categoryMap.set(normalized, category);
    if (!extensionMap.has(normalized)) {
      extensionMap.set(normalized, ext);
    }
    if (dlOnly) {
      viewerDownloadOnly.add(normalized);
    }
  }
  // Case-insensitive alias for xlsm MIME variant
  categoryMap.set("application/vnd.ms-excel.sheet.macroenabled.12", "sheet");
  return { categoryMap, extensionMap, viewerDownloadOnly };
}
const {
  categoryMap: MIME_TO_CATEGORY_MAP,
  extensionMap: MIME_TO_EXTENSION_MAP,
  viewerDownloadOnly: DOWNLOAD_ONLY_MIME_TYPES,
} = buildMimeMaps();
const TEXT_DOWNLOAD_ONLY_MIMES = new Set([
  "application/rtf",
  "text/rtf",
  "text/plain",
]);
/** Force attachment: inline SVG/HTML/XML/XHTML is stored XSS. */
const SCRIPTABLE_MIMES = new Set([
  "image/svg+xml",
  "text/html",
  "application/xhtml+xml",
  "text/xml",
  "application/xml",
  "application/xml; charset=utf-8",
  "application/xhtml",
]);
export function isScriptableMime(mime: string | null | undefined): boolean {
  if (!mime) return false;
  return SCRIPTABLE_MIMES.has(normalizeMime(mime));
}
export const PAGE_CONVERTIBLE_CATEGORIES = new Set(["pdf", "docs", "slides"]);
const EXTENSION_TO_MIME_MAP = new Map<string, string>();
const CATEGORY_TO_EXTENSIONS_MAP = new Map<string, string[]>();
function buildIndexes() {
  if (EXTENSION_TO_MIME_MAP.size > 0 && CATEGORY_TO_EXTENSIONS_MAP.size > 0)
    return;
  const categoryToExtensions = new Map<string, Set<string>>();
  for (const { mime, ext } of FILE_TYPE_REGISTRY) {
    if (!EXTENSION_TO_MIME_MAP.has(ext)) {
      EXTENSION_TO_MIME_MAP.set(ext, mime);
    }
  }
  for (const [ext, mime] of Object.entries(EXTENSION_ALIASES)) {
    EXTENSION_TO_MIME_MAP.set(ext, mime);
  }
  for (const [ext, mimeType] of EXTENSION_TO_MIME_MAP.entries()) {
    const category = getFileCategoryFromMime(mimeType);
    if (!category) continue;
    const set = categoryToExtensions.get(category) ?? new Set<string>();
    set.add(ext);
    categoryToExtensions.set(category, set);
  }
  for (const [category, extensions] of categoryToExtensions.entries()) {
    CATEGORY_TO_EXTENSIONS_MAP.set(category, Array.from(extensions));
  }
}
export function getFileCategoryFromMime(contentType: string): string | null {
  return MIME_TO_CATEGORY_MAP.get(normalizeMime(contentType)) ?? null;
}
export function resolveDocumentIconCategory(
  type: string | null | undefined,
  contentType: string | null | undefined,
): DocumentIconCategory | null {
  if (type === "notion") return "notion";
  if (type === "link") return "link";
  if (type && isFileCategory(type)) return type;
  if (!contentType) return null;
  const fromMime = getFileCategoryFromMime(contentType);
  if (fromMime && isFileCategory(fromMime)) return fromMime;
  const lower = contentType.toLowerCase();
  if (lower === "notion") return "notion";
  if (lower === "link") return "link";
  if (isFileCategory(lower)) return lower;
  return null;
}
export function documentTypeLabel(
  type: string | null | undefined,
  contentType: string | null | undefined,
): string {
  const cat = resolveDocumentIconCategory(type, contentType);
  if (cat) return cat.charAt(0).toUpperCase() + cat.slice(1);
  if (contentType?.includes("/")) {
    return contentType.split("/").pop()?.toUpperCase() ?? contentType;
  }
  return type ?? "-";
}
/** Fallback for when the browser reports `application/octet-stream`. */
export function getMimeFromExtension(
  extension: string | null | undefined,
): string | null {
  if (!extension) return null;
  buildIndexes();
  const ext = extension.replace(/^\.+/, "");
  return EXTENSION_TO_MIME_MAP.get(ext.toLowerCase()) ?? null;
}

export function getExtensionsForCategory(category: string | null): string[] {
  if (!category) return [];
  buildIndexes();
  const extensions = CATEGORY_TO_EXTENSIONS_MAP.get(category);
  return extensions ? extensions.slice() : [];
}
export function getExtensionFromMime(contentType: string): string | null {
  return MIME_TO_EXTENSION_MAP.get(normalizeMime(contentType)) ?? null;
}
/** Registry mime for the pdf category (single source for preview/delivery). */
export const PDF_MIME: string =
  FILE_TYPE_REGISTRY.find((entry) => entry.category === "pdf")?.mime ??
  "application/pdf";

/** Mimes the inline sheet preview can render: the XLSX family only.
 * (ods/numbers are registry sheets too, but the viewer is download-only
 * for them; csv/tsv preview as delimited text, see PREVIEW_CSV_MIMES.) */
export const PREVIEW_SHEET_MIMES: ReadonlySet<string> = new Set(
  FILE_TYPE_REGISTRY.filter(
    (entry) =>
      entry.category === "sheet" &&
      !entry.viewerDownloadOnly &&
      entry.ext !== "ods" &&
      entry.ext !== "csv" &&
      entry.ext !== "tsv",
  ).map((entry) => entry.mime.toLowerCase()),
);

/** Delimited-text preview mimes (registry csv/tsv + the common alias). */
export const PREVIEW_CSV_MIMES: ReadonlySet<string> = new Set([
  ...FILE_TYPE_REGISTRY.filter(
    (entry) => entry.ext === "csv" || entry.ext === "tsv",
  ).map((entry) => entry.mime.toLowerCase()),
  "application/csv",
]);

/** CAD mimes rendered through the image preview (dwg/dxf; obj/stl download-only). */
export const PREVIEW_CAD_MIMES: ReadonlySet<string> = new Set(
  FILE_TYPE_REGISTRY.filter(
    (entry) => entry.category === "cad" && !entry.viewerDownloadOnly,
  ).map((entry) => entry.mime.toLowerCase()),
);

export function isDwgMimeType(contentType: string | null | undefined): boolean {
  return normalizeMime(contentType ?? "") === "image/vnd.dwg";
}
export function isViewerDownloadOnlyMime(
  contentType: string | null | undefined,
): boolean {
  if (!contentType) return false;
  return DOWNLOAD_ONLY_MIME_TYPES.has(normalizeMime(contentType));
}
export function isDownloadOnlyByFileProfile(params: {
  type: string | null;
  contentType: string | null;
  fileSize?: number | null | undefined;
}): boolean {
  const { type, contentType, fileSize } = params;
  const ct = contentType ? normalizeMime(contentType) : null;
  const t = type;
  const isArchiveType = t === "zip";
  const isMapType = t === "map";
  const isEmailType = t === "email";
  const isTextFile = ct != null && TEXT_DOWNLOAD_ONLY_MIMES.has(ct);
  const isLargeSpreadsheet =
    t === "sheet" && fileSize != null && fileSize > MAX_SHEET_VIEW_BYTES;
  const isLargeCad =
    t === "cad" && fileSize != null && fileSize > MAX_CAD_VIEW_BYTES;
  const isDwgFile = isDwgMimeType(ct);
  const isUnsupportedViewerMime =
    ct != null && DOWNLOAD_ONLY_MIME_TYPES.has(ct);
  return (
    isArchiveType ||
    isMapType ||
    isEmailType ||
    isTextFile ||
    isLargeSpreadsheet ||
    isLargeCad ||
    isDwgFile ||
    isUnsupportedViewerMime
  );
}
export function isEffectiveDownloadOnly(params: {
  downloadOnly?: boolean | null | undefined;
  type?: string | null | undefined;
  contentType?: string | null | undefined;
  fileSize?: number | null | undefined;
}): boolean {
  if (params.downloadOnly) return true;
  return isDownloadOnlyByFileProfile({
    type: params.type ?? null,
    contentType: params.contentType ?? null,
    fileSize: params.fileSize ?? null,
  });
}
export function isPageConvertibleType(
  contentTypeOrDocumentType: string,
): boolean {
  if (!contentTypeOrDocumentType) return false;
  if (
    contentTypeOrDocumentType.includes("/") &&
    isViewerDownloadOnlyMime(contentTypeOrDocumentType)
  ) {
    return false;
  }
  if (PAGE_CONVERTIBLE_CATEGORIES.has(contentTypeOrDocumentType)) {
    return true;
  }
  const category =
    contentTypeOrDocumentType.includes("/") ||
    contentTypeOrDocumentType.includes(".")
      ? getFileCategoryFromMime(contentTypeOrDocumentType)
      : contentTypeOrDocumentType;
  return PAGE_CONVERTIBLE_CATEGORIES.has(category as "pdf" | "docs" | "slides");
}
export function docTypeFromExt(
  extension: string | null | undefined,
): "pdf" | "docs" | "slides" | null {
  if (!extension) return null;
  const ext = extension.replace(/^\.+/, "");
  const normalized = ext.toLowerCase();
  if (["doc", "docx"].includes(normalized)) return "docs";
  if (["ppt", "pptx"].includes(normalized)) return "slides";
  if (normalized === "pdf") return "pdf";
  return null;
}
const formatList = (arr: string[]): string => {
  if (!arr.length) return "";
  if (arr.length === 1) return arr[0] ?? "";
  const last = arr.at(-1);
  return `${arr.slice(0, -1).join(", ")} and ${last ?? ""}`;
};
export const getUploadNote = (
  tr: MsgTr | undefined,
  extensions: readonly string[],
) => {
  const display = extensions
    .map((ext) => ext.trim())
    .filter((ext) => ext.length > 0)
    .map((ext) => (ext.includes("/") ? ext : `.${ext.replace(/^\.+/, "")}`));
  const formatted = display.length ? formatList(display) : "supported";
  if (tr) {
    // Macro call stays inside the function: module-level msg`` would execute
    // at import time and break non-bundler consumers.
    return tr(msg`You can upload {formatted} files.`, { formatted });
  }
  return `You can upload ${formatted} files.`;
};
