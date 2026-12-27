import "server-only";

import { NextResponse } from "next/server";
import { z } from "zod";

import { EXPORT_FORMATS } from "@hvelv/shared/lib/exportFormat";
import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  type ExportBuilders,
  type ExportOptions,
  type ExportTruncation,
} from "@/features/content/server/exports/exportHelpers";
import {
  EXPORT_MAX_ROWS,
  EXPORT_PAGE_SIZE,
  NO_EXPORT_DATA_MESSAGE,
  parseCols,
  type ExportFormat,
} from "@/features/content/shared/exports/exportColumns.ts";
import {
  ExportPaginationError,
  paginateExportCursor as paginateExportCursorPage,
  paginateExport as paginateExportPage,
} from "@/features/content/shared/exports/pipeline/paginate.ts";
import { ApiError } from "@/lib/api/errors";
import { parseAnalyticsUrlBound } from "@/lib/localization/analyticsRangeUrl";
import { tzFromParams } from "@/lib/localization/apiTz";
import { buildAttachmentDisposition } from "@/lib/storage/contentDisposition";

const formatSchema = z.enum(EXPORT_FORMATS);

const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Travels into the file so a partial export is never mistaken for a complete one. */
function exportTruncation(opts: {
  truncated: boolean;
  exportedRows: number;
  /** Omit when the count is not a row count. */
  totalRows?: number | undefined;
}): ExportTruncation | undefined {
  if (!opts.truncated) return undefined;
  return {
    exportedRows: opts.exportedRows,
    totalRows: opts.totalRows,
    maxRows: EXPORT_MAX_ROWS,
  };
}

/** Empty result → 422 with a stable code (no blank file, no string matching). */
function assertExportRows(count: number, translate: MsgTr) {
  if (count === 0) {
    throw new ApiError({
      code: "no_export_data",
      message: translate(NO_EXPORT_DATA_MESSAGE),
    });
  }
}

/** Parse a bound exactly like the matching list endpoint (date-only end covers
 *  the whole zoned day, naive timestamps are read in the org zone). Only the
 *  documented ISO shapes are accepted: no epoch, no free-form Date parsing. */
export function readIsoDate(
  params: URLSearchParams,
  key: string,
  timezone: string,
  role: "start" | "end",
): Date | undefined {
  const raw = params.get(key);
  if (raw == null || raw.trim() === "") return undefined;
  const date = parseAnalyticsUrlBound(raw, timezone, role, { strictIso: true });
  if (!date) {
    throw new ApiError({
      code: "bad_request",
      message: `Query "${key}" must be an ISO date (YYYY-MM-DD or YYYY-MM-DDTHH:mm[:ss][Z|±hh:mm])`,
    });
  }
  return date;
}

function asExportError<R>(run: Promise<R>): Promise<R> {
  return run.catch((error: unknown) => {
    if (error instanceof ExportPaginationError) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: `${error.message}. Retry, or narrow the filters.`,
      });
    }
    throw error;
  });
}

/** The range is half-open: equal bounds cover nothing, and an empty export is worth reporting. */
export function assertExportRange(since?: Date, until?: Date) {
  if (since && until && since.getTime() >= until.getTime()) {
    throw new ApiError({
      code: "bad_request",
      message: "Date range start must be before end",
    });
  }
}

export function parseExportRequest<T extends string>(
  search: URLSearchParams,
  allCols: readonly T[],
  orgTimezone?: string | null,
): { format: ExportFormat; timezone: string; columns: T[] } {
  const parsed = formatSchema.safeParse(search.get("format") ?? "");
  if (!parsed.success) {
    throw new ApiError({
      code: "bad_request",
      message: `Query "format" must be one of: ${EXPORT_FORMATS.join(", ")}`,
    });
  }

  const timezone = tzFromParams(search, orgTimezone);
  if (!search.get("timezone")?.trim() && !orgTimezone?.trim()) {
    throw new ApiError({
      code: "bad_request",
      message: 'Query "timezone" is required (or set an organization timezone)',
    });
  }

  const columns = parseCols(search.get("columns"), allCols);
  if (!columns) {
    throw new ApiError({
      code: "bad_request",
      message: 'Query "columns" must include at least one valid column',
    });
  }

  return {
    format: parsed.data,
    timezone,
    columns,
  };
}

export function paginateExport<T>(
  fetchPage: (
    page: number,
    perPage: number,
  ) => Promise<{ items: T[]; total?: number | undefined }>,
): Promise<{ items: T[]; truncated: boolean; total: number }> {
  return asExportError(
    paginateExportPage({
      fetchPage,
      perPage: EXPORT_PAGE_SIZE,
      maxRows: EXPORT_MAX_ROWS,
      // List surfaces keep the shared 10k wall; a bounded export may read
      // its own full window.
      maxOffset: EXPORT_MAX_ROWS,
    }),
  );
}

export function paginateExportCursor<T, C>(
  fetchPage: (
    cursor: C | undefined,
    perPage: number,
  ) => Promise<{
    items: T[];
    /** Required on the first page; follow pages may omit an uncounted total. */
    total?: number | undefined;
    nextCursor?: C | undefined;
  }>,
): Promise<{ items: T[]; truncated: boolean; total: number }> {
  return asExportError(
    paginateExportCursorPage({
      fetchPage,
      perPage: EXPORT_PAGE_SIZE,
      maxRows: EXPORT_MAX_ROWS,
    }),
  );
}

export async function exportBody(
  format: ExportFormat,
  builders: ExportBuilders,
): Promise<string | Uint8Array> {
  if (format === "csv") return builders.csv();
  if (format === "json") return builders.json();
  return builders.xlsx();
}

export function contentTypeFor(format: ExportFormat): string {
  if (format === "csv") return "text/csv; charset=utf-8";
  if (format === "json") return "application/json; charset=utf-8";
  return XLSX_MIME;
}

function exportFileResponse(
  body: string | Uint8Array,
  opts: {
    filename: string;
    format: ExportFormat;
    truncated: boolean;
  },
): NextResponse {
  const headers: Record<string, string> = {
    "Content-Disposition": buildAttachmentDisposition(opts.filename),
    "Cache-Control": "private, no-store",
    "Content-Type": contentTypeFor(opts.format),
  };
  if (opts.truncated) {
    headers["X-Export-Truncated"] = "true";
    headers["X-Export-Max-Rows"] = String(EXPORT_MAX_ROWS);
  }
  return new NextResponse(typeof body === "string" ? body : Buffer.from(body), {
    status: 200,
    headers,
  });
}

/** An export's file, name and whether it holds every matching row; every export ends the same way. */
export async function exportRows<T, C extends string>(options: {
  translate: MsgTr;
  format: ExportFormat;
  timezone: string;
  columns: C[];
  rows: T[];
  build: (rows: T[], exportOptions: ExportOptions<C>) => ExportBuilders;
  filename: string;
  /** The query says the room holds more rows than this answer. */
  truncated?: boolean | undefined;
  /** Rows the query matched, when it could count them. */
  totalRows?: number | undefined;
}): Promise<NextResponse> {
  const truncated = options.truncated === true;
  assertExportRows(options.rows.length, options.translate);

  const exportOptions: ExportOptions<C> = {
    translate: options.translate,
    timezone: options.timezone,
    columns: options.columns,
    // The file carries the marker: a partial export must never look complete.
    truncation: exportTruncation({
      truncated,
      exportedRows: options.rows.length,
      totalRows: options.totalRows,
    }),
  };
  const body = await exportBody(
    options.format,
    options.build(options.rows, exportOptions),
  );

  return exportFileResponse(body, {
    filename: options.filename,
    format: options.format,
    truncated,
  });
}
