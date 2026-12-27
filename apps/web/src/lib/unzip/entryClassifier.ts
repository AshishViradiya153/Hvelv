import "server-only";

import {
  getFileCategoryFromMime,
  getMimeFromExtension,
  normalizeMime,
} from "@/lib/constants/fileTypes";
import { getFileExtension } from "@/lib/utils/file/fileHelpers";

// Never extracted: executable/script extensions refused at unzip time, in
// addition to createDocument's plan-extension allowlist and content probe.
const DENYLISTED_EXTENSIONS = new Set([
  "exe",
  "msi",
  "msp",
  "bat",
  "cmd",
  "com",
  "scr",
  "pif",
  "vbs",
  "vbe",
  "wsf",
  "wsh",
  "sh",
  "bash",
  "csh",
  "zsh",
  "ksh",
  "fish",
  "py",
  "pyc",
  "pyw",
  "rb",
  "pl",
  "pm",
  "php",
  "apk",
  "dll",
  "so",
  "dylib",
  "dmg",
  "pkg",
  "deb",
  "rpm",
  "class",
  "swf",
]);

/** File categories that are archives themselves → nested extraction is skipped. */
const NESTED_ARCHIVE_EXTENSIONS = new Set([
  "zip",
  "zipx",
  "jar",
  "war",
  "cbz",
  "rar",
  "7z",
  "tar",
  "gz",
  "bz2",
  "bz",
  "xz",
  "tgz",
  "tbz2",
]);

type ClassifiedEntry =
  | { kind: "file"; type: string | null; contentType: string | null }
  | { kind: "skip"; reason: string };

export function classifyZipEntry(fileName: string): ClassifiedEntry {
  const ext = getFileExtension(fileName) ?? "";
  if (!ext) {
    return {
      kind: "skip",
      reason: "unsupported file type (no extension)",
    };
  }
  if (DENYLISTED_EXTENSIONS.has(ext)) {
    return { kind: "skip", reason: `blocked file type (.${ext})` };
  }
  if (NESTED_ARCHIVE_EXTENSIONS.has(ext)) {
    return {
      kind: "skip",
      reason: "nested archives are not supported",
    };
  }

  const mime = getMimeFromExtension(ext);
  if (!mime) {
    return { kind: "skip", reason: `unsupported file type (.${ext})` };
  }
  const normalizedMime = normalizeMime(mime);
  const type = getFileCategoryFromMime(normalizedMime);
  return { kind: "file", type, contentType: normalizedMime };
}
