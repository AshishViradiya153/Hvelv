import { isDownloadActive, type DownloadJob } from "./downloadJob";

export const DOCK_ROW_LIMIT = 8;

/** Jobs that just finished and should linger: only an active -> COMPLETED
 *  transition counts, so the first snapshot of an old completed list does
 *  not re-announce every row. */
export function newlyCompletedIds(args: {
  downloads: DownloadJob[];
  previous: ReadonlyMap<string, DownloadJob["status"]>;
  lingering: ReadonlySet<string>;
}): string[] {
  return args.downloads
    .filter((download) => {
      const before = args.previous.get(download.id);
      return (
        download.status === "COMPLETED" &&
        before !== undefined &&
        isDownloadActive({ status: before }) &&
        !args.lingering.has(download.id)
      );
    })
    .map((download) => download.id);
}

/** Rows the dock shows. Active jobs always outrank finished ones (a finished
 *  row must never push a preparing one out of the limited list); the
 *  highlighted job outranks other finished rows so a toast's target is seen. */
export function selectDockRows(args: {
  downloads: DownloadJob[];
  lingerIds: readonly string[];
  highlightJobId: string | null;
  limit?: number | undefined;
}): DownloadJob[] {
  const lingering = new Set(args.lingerIds);
  const rank = (download: DownloadJob): number => {
    if (isDownloadActive(download)) return 0;
    return download.id === args.highlightJobId ? 1 : 2;
  };
  return args.downloads
    .filter(
      (download) =>
        isDownloadActive(download) ||
        lingering.has(download.id) ||
        download.id === args.highlightJobId,
    )
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, args.limit ?? DOCK_ROW_LIMIT);
}
