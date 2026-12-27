import {
  decodeTusId,
  TUS_DASHBOARD_PATH,
  tusIdFromUrl,
} from "@/lib/storage/tusKey";

export function parentPath(
  relativePath: string | null | undefined,
): string | null {
  if (!relativePath) return null;

  const parts = relativePath.split("/").filter(Boolean);
  if (parts.length <= 1) return null;

  parts.pop();
  return parts.join("/") || null;
}

export function normalizeFolderPath(path: string): string {
  const parts = path
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .replace(/\/+/g, "/")
    .split("/")
    .filter(Boolean);
  if (parts.some((part) => part === "." || part === "..")) return "";
  return parts.join("/");
}

const MAX_PATH_DEPTH = 20;
const MAX_SEGMENT_LENGTH = 255;
const DOT_ONLY_SEGMENT = /^(\.{1,2})$/;

/** Parent directory for an uploaded relative path; null for a bare file name. */
export function normalizeRelativeFolderPath(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\0/g, "");
  if (!trimmed) return null;
  const parts = trimmed.replace(/\\/g, "/").split("/").filter(Boolean);
  // Reject "." and ".." segments, over-length names and extra depth.
  for (const part of parts) {
    if (DOT_ONLY_SEGMENT.test(part) || part.length > MAX_SEGMENT_LENGTH) {
      return null;
    }
    if (part.includes("/") || part.includes("\\") || part.includes("\0")) {
      return null;
    }
  }
  if (parts.length <= 1) return null;
  if (parts.length > MAX_PATH_DEPTH) return null;
  parts.pop();
  return parts.join("/") || null;
}

/** True when the path came from a folder drag/browse. */
export function isNestedPath(relativePath: string | null | undefined): boolean {
  return normalizeRelativeFolderPath(relativePath) != null;
}

export function hasNestedPaths(
  files: Array<{ relativePath?: string | null | undefined }>,
): boolean {
  return files.some((file) => isNestedPath(file.relativePath));
}

/** Null when undecodable — callers must not fall back to the raw id segment. */
export function decodeTusKey(uploadUrl: string): string | null {
  const encodedId = tusIdFromUrl(uploadUrl, TUS_DASHBOARD_PATH);
  if (!encodedId) return null;
  // Raw (unencoded) ids predate the base64url codec.
  if (encodedId.includes("/")) return encodedId;
  return decodeTusId(encodedId);
}
