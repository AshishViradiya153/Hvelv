/** A duration sort with unmeasured rows silently ranks them last (viewedAt
 *  tiebreak), so the order is wrong - refuse regardless of requested columns. */
export function durationExportRefusal(args: {
  /** Duration columns were requested. */
  needDurations: boolean;
  sortByDuration: boolean;
  durationsIncomplete: boolean;
  durationSortTruncated: boolean;
}): "duration_sort_truncated" | "durations_incomplete" | null {
  if (args.durationSortTruncated) return "duration_sort_truncated";
  if ((args.needDurations || args.sortByDuration) && args.durationsIncomplete) {
    return "durations_incomplete";
  }
  return null;
}
