import { defined } from "@/lib/defined";

import "server-only";

import { isSystemFile } from "@/lib/utils/file/filterSystemFiles";

import { UNZIP_MAX_PATH_DEPTH, UNZIP_MAX_PATH_LENGTH } from "./limits";

type SanitizedEntryPath =
  | {
      ok: true;
      dirs: string[];
      fileName: string;
    }
  | {
      ok: false;
      reason: string;
    };
/** Rejects unsafe paths and system files. */
export function sanitizeZipEntryPath(raw: string): SanitizedEntryPath {
  const normalized = raw.replace(/\\/g, "/").trim();
  if (!normalized) return { ok: false, reason: "empty entry path" };
  if (normalized.includes("\0")) {
    return { ok: false, reason: "unsafe path" };
  }
  const rawSegments = normalized.split("/").filter((s) => s.length > 0);
  if (
    normalized.startsWith("/") ||
    rawSegments.some(
      (s) => s === ".." || /^[a-zA-Z]:$/.test(s) || s.includes(":"),
    )
  ) {
    return { ok: false, reason: "unsafe path" };
  }
  // "." segments are normalized away (`./a/b.txt` is how many tools write
  // archives); only traversal/absolute shapes above are rejected.
  const segments = rawSegments.filter((s) => s !== ".");
  if (segments.length === 0) {
    return { ok: false, reason: "empty entry path" };
  }
  if (segments.length > UNZIP_MAX_PATH_DEPTH) {
    return { ok: false, reason: "path depth exceeds limit" };
  }
  const fileName = defined(segments.at(-1));
  if (!fileName) return { ok: false, reason: "empty file name" };
  if (fileName.length > 255) {
    return { ok: false, reason: "file name too long" };
  }
  // Folder segments must satisfy the folder builder's own validation
  // (length ≤255, no [<>:"|?*]); one invalid folder would otherwise fail
  // folder creation for the whole archive and dump files at the root.
  const dirs = segments.slice(0, -1);
  if (dirs.some((s) => s.length > 255)) {
    return { ok: false, reason: "folder name too long" };
  }
  if (dirs.some((s) => /[<>:"|?*]/.test(s))) {
    return { ok: false, reason: "invalid folder name" };
  }
  const pathLength = normalized.length;
  if (pathLength > UNZIP_MAX_PATH_LENGTH) {
    return { ok: false, reason: "path too long" };
  }
  // Filter files and dirs at any depth.
  if (
    segments.some(
      (s) => s === "__MACOSX" || isSystemFile(s) || isSystemFile(normalized),
    )
  ) {
    return { ok: false, reason: "system file" };
  }
  return { ok: true, dirs, fileName };
}
