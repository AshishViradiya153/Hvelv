import { ApiError } from "@/lib/api/errors";

export const ZIP_MAX_ITEMS = 1000;

/** Concurrent QUEUED/RUNNING viewer ZIP jobs per org (abuse bound: a
 *  cookieless fresh-view loop must not queue unbounded 1000-file jobs). */
export const MAX_CONCURRENT_VIEWER_ZIP_JOBS = 10;

export function assertZipItemCount(count: number): void {
  if (count <= ZIP_MAX_ITEMS) return;
  throw new ApiError({
    code: "payload_too_large",
    message: `This export holds too many files. Download it in smaller parts (max ${ZIP_MAX_ITEMS}).`,
  });
}

/** Nothing to queue: an empty manifest or an empty file list is refused before
 *  any job row or Trigger run exists. */
export function assertExportSelectionNonEmpty(
  manifestItems: number,
  zipItems: number,
): void {
  if (manifestItems > 0 && zipItems > 0) return;
  throw new ApiError({ code: "bad_request", message: "Nothing to export" });
}

/** The archive builder produced no file entries (empty folders do not count). */
export function assertZipHasFiles(fileKeys: number): void {
  if (fileKeys > 0) return;
  throw new ApiError({ code: "not_found", message: "No files to download" });
}
