import { Uppy, type UploadResult, type UppyFile } from "@uppy/core";

import type { UploadBody, UploadMeta } from "@/hooks/upload/uppyContext";
import {
  getFileCategoryFromMime,
  MAX_SHEET_VIEW_BYTES,
} from "@/lib/constants/fileTypes";
import { sanitizeSheetNames } from "@/lib/sheet/sheetNames";
import {
  getUppyFileData,
  pageCountFromUpload,
  requestPageCount,
} from "@/lib/utils/upload/uppyPages";

export type FileType = UppyFile<UploadMeta, UploadBody>;
export type UploadResultType = UploadResult<UploadMeta, UploadBody>;

export const CLEANUP_DELAY_MS = 1000;
export const FULL_CLEANUP_DELAY_MS = 2000;
export const MODAL_CLEANUP_DELAY = 5000;

export async function extractSheetNamesFromFile(
  file: File | Blob,
): Promise<string[]> {
  if (file.size > MAX_SHEET_VIEW_BYTES) {
    return [];
  }

  try {
    const { read } = await import("xlsx");
    const arrayBuffer = await file.arrayBuffer();
    const workbook = read(arrayBuffer, {
      type: "array",
      bookSheets: true, // parse only the sheet-name index (no row/cell parsing)
    });
    return sanitizeSheetNames(workbook.SheetNames);
  } catch (error) {
    console.warn("Failed to extract sheet names:", error);
    return [];
  }
}

export async function extractFileMetadata(
  uppyFile: FileType,
  options: {
    uppy?: Uppy<UploadMeta, UploadBody> | null | undefined;
    pageCountMap?: Map<string, number | null> | undefined;
  } = {},
) {
  const fileObj = getUppyFileData(uppyFile);
  if (!fileObj) {
    return {
      pageCount: null,
      sheetNames: null,
    };
  }

  const fileCategory = getFileCategoryFromMime(uppyFile.type || "");
  const isSheet = fileCategory === "sheet";

  const [pageCount, sheetNames] = await Promise.all([
    options.uppy
      ? requestPageCount(options.uppy, uppyFile, options.pageCountMap)
      : pageCountFromUpload(uppyFile),
    isSheet
      ? extractSheetNamesFromFile(fileObj)
      : Promise.resolve<string[] | null>(null),
  ]);

  return {
    pageCount,
    sheetNames,
  };
}
