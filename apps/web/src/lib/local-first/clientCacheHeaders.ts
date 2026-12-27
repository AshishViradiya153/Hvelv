/** No DOM APIs - safe on both client stores and server handlers. */

/** Own reuse window, not Cache-Control: the HTTP cache is not principal-scoped and would leak across users. */
export const CLIENT_CACHE_TTL_HEADER = "X-Hvelv-Cache-Ttl";

/** Response reuse window in ms; zero means the server granted none. */
export function readClientCacheTtl(response: Response): number {
  const raw = response.headers.get(CLIENT_CACHE_TTL_HEADER);
  if (!raw) return 0;
  const seconds = Number.parseInt(raw, 10);
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  return seconds * 1000;
}
