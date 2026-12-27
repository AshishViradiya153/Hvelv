import {
  getFileBase,
  getFileExt,
  withPreservedExt,
} from "@/lib/utils/file/fileNameParts";

export const FOLDER_NAME_MAX = 100;

/** Basename only (both separators); empty → "upload". Client-safe: no node:path. */
export function safeName(raw: string): string {
  const trimmed = raw.trim().replace(/\0/g, "");
  const sep = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  const base = sep >= 0 ? trimmed.slice(sep + 1) : trimmed;
  return base.length > 0 ? base : "upload";
}

/** keepExt=true (rename) keeps the original extension; false (replace) lets the new one win. */
export function resolveName(
  current: string,
  next: string,
  keepExt: boolean,
): string {
  return keepExt ? withPreservedExt(current, next) : next.trim();
}

export function clampName(name: string): string {
  // Names can hold emoji: slice code points, not UTF-16 units, or a cut
  // through a surrogate pair yields an invalid lone surrogate.
  const codePoints = [...name];
  return codePoints.length > 255 ? codePoints.slice(0, 255).join("") : name;
}

export const fileExt = getFileExt;
export const fileBase = getFileBase;
