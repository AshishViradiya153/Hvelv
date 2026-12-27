import type { Body, Meta, Uppy, UppyFile } from "@uppy/core";
import { toast } from "sonner";

import {
  MAX_PAGES_LIMIT,
  multiFilesPageLimitMsg,
  pageLimitExceededMsg,
} from "@/lib/constants/content";
import { getFileCategoryFromMime } from "@/lib/constants/fileTypes";
import { defined } from "@/lib/defined";
import { getPageCount } from "@/lib/utils/getPageCount";

interface UppyFilePageCountSource {
  id: string;
  type?: string | null | undefined;
  data?: unknown;
}
const inFlightCounts = new WeakMap<
  object,
  Map<string, Promise<number | null>>
>();
function inFlightFor(uppy: object): Map<string, Promise<number | null>> {
  let counts = inFlightCounts.get(uppy);
  if (!counts) {
    counts = new Map();
    inFlightCounts.set(uppy, counts);
  }
  return counts;
}
export function getUppyFileData(
  uppyFile: UppyFilePageCountSource,
): File | Blob | null {
  if (uppyFile.data instanceof File || uppyFile.data instanceof Blob) {
    return uppyFile.data;
  }
  return null;
}
function defaultPageCountOnError(fileType: string | null): number | null {
  if (!fileType) return 1;
  const fileCategory = getFileCategoryFromMime(fileType);
  if (!fileCategory) return 1;
  const noPageCountCategories = ["video", "zip", "map", "email"];
  return noPageCountCategories.includes(fileCategory) ? null : 1;
}
export async function pageCountFromUpload(
  uppyFile: UppyFilePageCountSource,
): Promise<number | null> {
  const fileObj = getUppyFileData(uppyFile);
  if (!fileObj) return null;
  try {
    return await getPageCount(uppyFile.type || null, fileObj);
  } catch (error) {
    console.error(`Error extracting page count for ${uppyFile.id}:`, error);
    return defaultPageCountOnError(uppyFile.type || null);
  }
}
/** Single-flight per file id: later callers join the running parse. */
export function requestPageCount(
  uppy: object,
  uppyFile: UppyFilePageCountSource,
  pageCountMap?: Map<string, number | null>,
): Promise<number | null> {
  const counts = inFlightFor(uppy);
  const existing = counts.get(uppyFile.id);
  if (existing) return existing;
  const promise = pageCountFromUpload(uppyFile)
    .then((pageCount) => {
      if (pageCountMap && pageCount !== null) {
        pageCountMap.set(uppyFile.id, pageCount);
      }
      return pageCount;
    })
    .finally(() => {
      counts.delete(uppyFile.id);
    });
  counts.set(uppyFile.id, promise);
  return promise;
}

export async function settlePageCounts(
  uppy: object,
  fileIds: readonly string[],
  timeoutMs = 1500,
): Promise<void> {
  const counts = inFlightFor(uppy);
  const pending = fileIds
    .map((id) => counts.get(id))
    .filter((promise): promise is Promise<number | null> => Boolean(promise));
  if (pending.length === 0) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs);
  });
  try {
    await Promise.race([
      Promise.allSettled(pending).then(() => undefined),
      deadline,
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
function showPageLimitToast(
  fileNames: string[],
  options?: {
    title?: string | undefined;
    duration?: number | undefined;
  },
): void {
  if (fileNames.length === 0) return;
  const fileCount = fileNames.length;
  const firstFile = fileNames[0];
  const message =
    fileCount === 1 && firstFile
      ? pageLimitExceededMsg(firstFile)
      : multiFilesPageLimitMsg(fileCount);
  toast.error(options?.title ?? "Page limit exceeded", {
    description: message,
    duration: options?.duration ?? 5000,
  });
}
interface PageCountOptions {
  pageCountMap?: Map<string, number | null> | undefined;
  enforceLimit?: boolean | undefined;
  firstFileOnly?: boolean | undefined;
  requireFileInstance?: boolean | undefined;
  toastTitle?: string | undefined;
}
export interface PageCountOutcome {
  fileId: string;
  pageCount: number | null;
  removed: boolean;
}
export async function validateUppyFilesPageCount<
  M extends Meta,
  B extends Body,
>(
  uppy: Uppy<M, B>,
  files: UppyFile<M, B>[],
  options: PageCountOptions = {},
): Promise<{
  results: PageCountOutcome[];
  exceedingFileNames: string[];
}> {
  const {
    pageCountMap,
    enforceLimit = true,
    firstFileOnly = false,
    requireFileInstance = false,
    toastTitle,
  } = options;
  const filesToProcess =
    firstFileOnly && files.length > 0 ? [defined(files[0])] : files;
  const exceedingFileNames: string[] = [];
  const results: PageCountOutcome[] = [];
  const extractionPromises = filesToProcess.map(async (file) => {
    const uppyFile = uppy.getFile(file.id);
    if (requireFileInstance && !(uppyFile.data instanceof File)) {
      return { fileId: file.id, pageCount: null, removed: false };
    }
    const pageCount = await requestPageCount(uppy, uppyFile, pageCountMap);
    if (enforceLimit && pageCount !== null && pageCount > MAX_PAGES_LIMIT) {
      exceedingFileNames.push(uppyFile.name || file.id);
      uppy.removeFile(file.id);
      return { fileId: file.id, pageCount: null, removed: true };
    }
    return { fileId: file.id, pageCount, removed: false };
  });
  const settled = await Promise.allSettled(extractionPromises);
  for (const result of settled) {
    if (result.status === "fulfilled") {
      results.push(result.value);
    }
  }
  if (exceedingFileNames.length > 0) {
    showPageLimitToast(exceedingFileNames, { title: toastTitle });
  }
  return { results, exceedingFileNames };
}
interface SetupPageCountOptions extends PageCountOptions {
  onBatchComplete?: (() => void) | undefined;
}
export function setupPageCount<M extends Meta, B extends Body>(
  uppy: Uppy<M, B>,
  options: SetupPageCountOptions = {},
): () => void {
  const { onBatchComplete, ...validateOptions } = options;
  // Uppy never awaits `files-added` listeners, so this cannot delay the upload.
  const onFilesAdded = (files: UppyFile<M, B>[]) => {
    if (files.length === 0) {
      onBatchComplete?.();
      return;
    }
    void validateUppyFilesPageCount(uppy, files, validateOptions).finally(() =>
      onBatchComplete?.(),
    );
  };
  uppy.on("files-added", onFilesAdded);
  // Parsed counts are keyed by ephemeral file id: drop them when files leave
  // so the map cannot grow across batches for the uppy lifetime.
  const onFileRemoved = (file: UppyFile<M, B>) => {
    options.pageCountMap?.delete(file.id);
  };
  const onCancelAll = () => {
    options.pageCountMap?.clear();
  };
  uppy.on("file-removed", onFileRemoved);
  uppy.on("cancel-all", onCancelAll);
  return () => {
    uppy.off("files-added", onFilesAdded);
    uppy.off("file-removed", onFileRemoved);
    uppy.off("cancel-all", onCancelAll);
  };
}
