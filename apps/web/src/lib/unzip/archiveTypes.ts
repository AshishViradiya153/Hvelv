import { getFileExtension } from "@/lib/utils/file/fileHelpers";

/** Zip-family archives yauzl can read. */
export const ARCHIVE_EXTS = ["zip", "zipx", "jar", "war", "cbz"] as const;

export const ARCHIVE_EXTENSIONS = ARCHIVE_EXTS.join(", ");

export const SUPPORTED_ARCHIVE_ACCEPT = ARCHIVE_EXTS.map((e) => `.${e}`).join(
  ",",
);

export function isSupportedArchiveName(fileName: string): boolean {
  const ext = getFileExtension(fileName);
  if (!ext) return false;
  return (ARCHIVE_EXTS as readonly string[]).includes(ext);
}
