import type { Uppy, UppyFile } from "@uppy/core";

import {
  getFileExtension,
  getMimeHintFromLocalFile,
} from "@/lib/utils/file/fileHelpers";
import { isSystemFile } from "@/lib/utils/file/filterSystemFiles";

export const TUS_MAX_BYTES = 40 * 1024 * 1024 * 1024;

export const MAX_FILES_BATCH = 100;

export interface UppyRestrictions {
  maxNumberOfFiles: number;
  maxFileSize?: number | undefined;
  allowedFileTypes?: string[] | undefined;
}

/**
 * Normalize for Uppy's `allowedFileTypes`: bare or dotted in, one dot out.
 */
export function toUppyAllowedFileTypes(
  extensions: readonly string[],
): string[] {
  const normalized = new Set<string>();
  for (const entry of extensions) {
    const trimmed = entry.trim().toLowerCase();
    if (!trimmed) continue;
    if (trimmed.includes("/")) {
      normalized.add(trimmed);
      continue;
    }
    const bare = trimmed.replace(/^\.+/, "");
    if (bare) normalized.add(`.${bare}`);
  }
  return [...normalized];
}

export function mergeRestrictions(
  overrides?: Partial<UppyRestrictions>,
): UppyRestrictions {
  const { allowedFileTypes, ...rest } = overrides ?? {};
  return {
    maxNumberOfFiles: MAX_FILES_BATCH,
    ...rest,
    ...(allowedFileTypes != null
      ? { allowedFileTypes: toUppyAllowedFileTypes(allowedFileTypes) }
      : {}),
  };
}

export function warnRestriction(
  fileName: string,
  reason: string,
  source = "upload",
): void {
  if (process.env.NODE_ENV === "production") return;
  console.warn(`[${source}] upload restricted`, { fileName, reason });
}

export function validateUpload(file: {
  name: string;
  type: string | null | undefined;
}): {
  valid: boolean;
  reason?: string | undefined;
  normalizedType?: string | undefined;
} {
  const ext = getFileExtension(file.name);
  if (!ext) {
    return {
      valid: false,
      reason: `${file.name} has no file extension`,
    };
  }

  const mime =
    getMimeHintFromLocalFile({ name: file.name, type: file.type }) ?? "";

  return { valid: true, ...(mime ? { normalizedType: mime } : {}) };
}

export function setupUploadValidation<
  TMeta extends Record<string, unknown>,
  TBody extends Record<string, unknown>,
>(uppy: Uppy<TMeta, TBody>): () => void {
  const onAdded = (file: UppyFile<TMeta, TBody>) => {
    if (isSystemFile(file.name || file.id)) {
      uppy.removeFile(file.id);
      return;
    }

    const result = validateUpload({
      name: file.name,
      type: file.type,
    });

    if (!result.valid && result.reason) {
      warnRestriction(file.name, result.reason);
      uppy.removeFile(file.id);
      uppy.emit("restriction-failed", file, new Error(result.reason));
      return;
    }

    if (result.normalizedType) {
      file.type = result.normalizedType;
    }
  };

  uppy.on("file-added", onAdded);

  return () => {
    uppy.off("file-added", onAdded);
  };
}
