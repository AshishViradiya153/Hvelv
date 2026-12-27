import { msg } from "@lingui/core/macro";

import { csvRows } from "@hvelv/shared/lib/csv";
import { exportTruncationNotice } from "@hvelv/shared/lib/exportTruncation";
import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import type { EngagedViewer } from "@/features/analytics/shared/viewers/documentEngagement.ts";
import { saveBlobToDisk } from "@/lib/utils/file/downloadFile";

const COLUMNS = [
  msg`Viewer`,
  msg`Views`,
  msg`Avg Viewed %`,
  msg`Time spent (seconds)`,
  msg`Last Downloaded`,
  msg`Last Viewed`,
] as const;

const anonymousMessage = msg`Anonymous`;

function toEngagedViewersCsv(
  viewers: readonly EngagedViewer[],
  translate: MsgTr,
  total?: number | undefined,
): string {
  const columns = COLUMNS.map((column) => translate(column));
  const anonymousLabel = translate(anonymousMessage);
  const rows = viewers.map((viewer) => [
    [viewer.viewerName, viewer.viewerEmail].filter(Boolean).join(" ") ||
      anonymousLabel,
    viewer.views,
    viewer.avgViewedPercent.toFixed(1),
    viewer.timeSpentSeconds,
    viewer.lastDownloaded?.toISOString() ?? "",
    viewer.lastViewed.toISOString(),
  ]);
  const lines: Array<Array<string | number>> = [columns, ...rows];
  if (total != null && total > viewers.length) {
    // The panel list can be capped; the file must say it is partial.
    lines.push([
      exportTruncationNotice(translate, {
        exportedRows: viewers.length,
        totalRows: total,
      }),
    ]);
  }
  return csvRows(lines, { eol: "\r\n" });
}

export function downloadEngagedViewersCsv(
  viewers: readonly EngagedViewer[],
  translate: MsgTr,
  total?: number | undefined,
): void {
  saveBlobToDisk(
    // BOM so Excel reads non-ASCII viewer names as UTF-8.
    new Blob([`\uFEFF${toEngagedViewersCsv(viewers, translate, total)}`], {
      type: "text/csv;charset=utf-8;",
    }),
    "most-engaged-viewers.csv",
  );
}
