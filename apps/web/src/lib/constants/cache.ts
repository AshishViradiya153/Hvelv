/** Product cache timings; store retention/eviction live in `lib/indexeddb/policy.ts`. */

/** A view is closed once it has not been seen for this long. */
export const VIEW_CLOSED_AFTER_MS = 5 * 60 * 1000;

/** When view is fresh, the query revalidates this often (ms) so UI tracks background updates. */
export const VISIT_CACHE_REFRESH_MS = 20_000;
