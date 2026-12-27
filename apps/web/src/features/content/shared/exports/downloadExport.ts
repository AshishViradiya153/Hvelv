"use client";

import {
  EXPORT_MAX_ROWS,
  type ExportFormat,
} from "@/features/content/shared/exports/exportColumns.ts";
import { readRestErrorBody } from "@/lib/api/clientErrors";
import {
  filenameFromDisposition,
  saveBlobToDisk,
} from "@/lib/utils/file/downloadFile";

export function baseExportParams(
  format: ExportFormat,
  columns: readonly string[],
  timezone: string,
): URLSearchParams {
  return new URLSearchParams({
    format,
    columns: columns.join(","),
    timezone,
  });
}

export function setExportDateParams(
  params: URLSearchParams,
  since: string | undefined,
  until: string | undefined,
  fromKey: string,
  toKey: string,
) {
  if (since) params.set(fromKey, since);
  if (until) params.set(toKey, until);
}

export async function saveExportFile(
  res: Response,
  fallbackName: string,
): Promise<{ truncated: boolean; maxRows: number }> {
  const truncated = res.headers.get("X-Export-Truncated") === "true";
  const reported = Number.parseInt(
    res.headers.get("X-Export-Max-Rows") ?? "",
    10,
  );
  const maxRows = Number.isFinite(reported) ? reported : EXPORT_MAX_ROWS;
  const filename =
    filenameFromDisposition(res.headers.get("content-disposition")) ??
    fallbackName;
  saveBlobToDisk(await res.blob(), filename);
  return { truncated, maxRows };
}

export function exportErrorMessage(body: unknown, fallback: string): string {
  return readRestErrorBody(body, 0, fallback).message;
}

/** Stable error code, never the translated message. */
export function isNoExport(body: unknown): boolean {
  return readRestErrorBody(body, 0, "").code === "no_export_data";
}
