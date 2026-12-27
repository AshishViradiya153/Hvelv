import type { LinkClickMetrics } from "./analytics.ts";

export const EMPTY_LINK_CLICK_METRICS: LinkClickMetrics = {
  totalClicks: 0,
  uniqueVisitors: 0,
};

/** The pipe returns one aggregate row; a missing row is a measured zero. */
export function pickLinkClickMetrics(
  rows:
    | ReadonlyArray<{
        totalClicks?: number | null | undefined;
        uniqueVisitors?: number | null | undefined;
      }>
    | undefined
    | null,
): LinkClickMetrics {
  const row = rows?.[0];
  if (!row) return { ...EMPTY_LINK_CLICK_METRICS };
  return {
    totalClicks: row.totalClicks ?? 0,
    uniqueVisitors: row.uniqueVisitors ?? 0,
  };
}
