import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { saveBlobToDisk } from "@/lib/utils/file/downloadFile";

export const SHEET_IMPORT_MAX_BYTES = 5 * 1024 * 1024;

/** Default decompressed-row wall for a sheet import. */
export const SHEET_IMPORT_MAX_ROWS = 10_000;

const SHEET_MIME_TYPES = new Set([
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
  "text/csv",
]);

export function isSheetFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return (
    name.endsWith(".xlsx") ||
    name.endsWith(".xls") ||
    name.endsWith(".csv") ||
    SHEET_MIME_TYPES.has(file.type)
  );
}

export type SheetRead =
  | { ok: true; rows: Array<Record<string, unknown>> }
  | { ok: false; error: string };

/** Read the first sheet as headed rows with the guards every import needs:
 *  file size, declared range (before materializing rows) and parsed row count. */
export async function readFirstSheet(
  file: File,
  args: { maxRows: number; translate: MsgTr },
): Promise<SheetRead> {
  const { maxRows, translate } = args;
  if (!isSheetFile(file)) {
    return {
      ok: false,
      error: translate(msg`Please upload an Excel (.xlsx / .xls) or CSV file.`),
    };
  }
  if (file.size > SHEET_IMPORT_MAX_BYTES) {
    return {
      ok: false,
      error: translate(msg`File is too large. Maximum size is 5 MB.`),
    };
  }

  const [XLSX, buffer] = await Promise.all([
    import("xlsx"),
    file.arrayBuffer(),
  ]);
  const workbook = XLSX.read(buffer, {
    type: "array",
    cellDates: false,
    cellNF: false,
    cellText: false,
  });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    return { ok: false, error: translate(msg`Spreadsheet has no sheets.`) };
  }
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    return {
      ok: false,
      error: translate(msg`Could not read the first sheet.`),
    };
  }

  const tooManyRows = () => ({
    ok: false as const,
    error: translate(
      msg`Spreadsheet has too many rows. Maximum is ${maxRows} rows.`,
    ),
  });

  // Reject oversized sheets by declared range BEFORE materializing rows:
  // the compressed byte cap alone does not bound decompressed size.
  try {
    const ref = sheet["!ref"];
    const range = XLSX.utils.decode_range(typeof ref === "string" ? ref : "A1");
    if (range.e.r - range.s.r > maxRows) return tooManyRows();
  } catch {
    // Malformed/missing ref: the post-parse row cap below still applies.
  }

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
    raw: false,
  });
  if (rows.length > maxRows) return tooManyRows();
  return { ok: true, rows };
}

/** Write a one-sheet template and hand it to the browser. */
export async function downloadSheetTemplate(args: {
  rows: Array<Record<string, string | number>>;
  sheetName: string;
  fileName: string;
}): Promise<void> {
  const XLSX = await import("xlsx");
  const sheet = XLSX.utils.json_to_sheet(args.rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, args.sheetName);
  const buffer = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
  }) as ArrayBuffer;

  saveBlobToDisk(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    args.fileName,
  );
}
