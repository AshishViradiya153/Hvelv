import { msg } from "@lingui/core/macro";

import type { MsgTr } from "./i18n/msgTr.js";

export type ExportTruncationCounts = {
  exportedRows: number;
  /** Rows matched, when countable. */
  totalRows?: number | undefined;
  /** The cap that was hit, when the surface knows it. */
  maxRows?: number | undefined;
};

/** One wording for a partial export file: the counts when known, and the
 *  limit only when the caller can name the binding cap. */
export function exportTruncationNotice(
  tr: MsgTr,
  counts: ExportTruncationCounts,
): string {
  const formatNumber = (value: number) => value.toLocaleString("en-US");
  const exported = formatNumber(counts.exportedRows);
  const total = counts.totalRows;
  const scope =
    total != null && total > counts.exportedRows
      ? tr(msg`the first {first} of {total} rows`, {
          first: exported,
          total: formatNumber(total),
        })
      : tr(msg`{exported} rows`, { exported });

  return counts.maxRows != null
    ? tr(
        msg`Truncated export: showing {scope} (limit {maxRows}). Narrow the filters to export more.`,
        { scope, maxRows: formatNumber(counts.maxRows) },
      )
    : tr(
        msg`Truncated export: showing {scope}. Narrow the filters to export more.`,
        { scope },
      );
}
