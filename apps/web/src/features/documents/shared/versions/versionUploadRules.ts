import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { intersectExtensions } from "@/features/billing";
import {
  getExtensionsForCategory,
  getFileCategoryFromMime,
} from "@/lib/constants/fileTypes";

export function versionSourceCategory(doc: {
  contentType: string | null;
}): string | null {
  if (!doc.contentType) return null;
  return getFileCategoryFromMime(doc.contentType) || null;
}

export function versionAllowedExtensions(
  doc: { contentType: string | null },
  planExtensions: readonly string[],
): readonly string[] {
  const category = versionSourceCategory(doc);
  if (!category) return intersectExtensions(planExtensions);
  const categoryExts = getExtensionsForCategory(category);
  if (categoryExts.length === 0) return intersectExtensions(planExtensions);
  return intersectExtensions(planExtensions, categoryExts);
}

export function validateVersionSameCategory(
  doc: { contentType: string | null },
  uploadContentType: string,
  translate: MsgTr,
): { ok: true } | { ok: false; message: string } {
  const docCategory = versionSourceCategory(doc);
  const uploadCategory = getFileCategoryFromMime(uploadContentType);
  const mismatchMessage = translate(
    msg`New version must match the original file type.`,
  );
  if (!docCategory) {
    return uploadCategory
      ? {
          ok: false,
          message: mismatchMessage,
        }
      : { ok: true };
  }

  if (!uploadCategory || uploadCategory !== docCategory) {
    return {
      ok: false,
      message: mismatchMessage,
    };
  }

  return { ok: true };
}
