import "server-only";

import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { EXPORT_MAX_ROWS } from "@/features/content/shared/exports/exportColumns.ts";
import { ApiError } from "@/lib/api/errors";

/** Entries (root + folders + documents) one index file may hold. Path text is
 *  already budgeted by the tree read; this bounds the workbook rows built from
 *  it so a giant room fails loudly instead of exhausting memory mid-sheet. */
export const INDEX_FILE_MAX_ROWS = EXPORT_MAX_ROWS;

/** Over the limit the answer is a documented 413, never a partial index. */
export function assertIndexFileRowLimit(rowCount: number, translate: MsgTr) {
  if (rowCount <= INDEX_FILE_MAX_ROWS) return;
  throw new ApiError({
    code: "payload_too_large",
    message: translate(
      msg`This dataroom has too many items to generate an index file (limit {max}).`,
      { max: INDEX_FILE_MAX_ROWS.toLocaleString("en-US") },
    ),
  });
}

/** Root-only rooms still produce one row, so the row cap runs first: a giant
 *  room answers 413, an empty one 404, never a half-built index. */
export function assertIndexFileExportable(args: {
  rowCount: number;
  fileCount: number;
  folderCount: number;
  translate: MsgTr;
}): void {
  assertIndexFileRowLimit(args.rowCount, args.translate);
  if (args.fileCount > 0 || args.folderCount > 0) return;
  throw new ApiError({
    code: "not_found",
    message: "No dataroom items found",
  });
}
