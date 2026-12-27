/** Unread is probed up to this cap; above it every surface renders "99+". */
export const UNREAD_MAX = 99;

/** Feed page size for the bell panel. */
export const FEED_LIMIT = 30;

/** API page bounds for the notification feed. */
const DEFAULT_PAGE = 20;
export const PAGE_MAX = 50;

/** Clamp a probe result to the badge ceiling, never below zero. */
export function capUnread(count: number): number {
  // A failed probe can surface as NaN/Infinity; the badge must render a number.
  if (!Number.isFinite(count)) return 0;
  return Math.min(Math.max(count, 0), UNREAD_MAX);
}

/** Normalize an untrusted limit into the API's page bounds. */
export function clampPageSize(
  limit: number | null | undefined,
  fallback = DEFAULT_PAGE,
): number {
  const value =
    typeof limit === "number" && Number.isFinite(limit) ? limit : fallback;
  return Math.min(Math.max(Math.trunc(value), 1), PAGE_MAX);
}
