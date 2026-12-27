export const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

export const DEFAULT_RETRY_BASE_DELAY = 500;
export const DEFAULT_MAX_RETRY_DELAY = 30_000;

export function retryAfterMs(headers: Headers): number | undefined {
  const value = headers.get("retry-after");
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  if (Number.isNaN(date)) return undefined;
  return Math.max(0, date - Date.now());
}

export function backoffDelay(
  attempt: number,
  baseDelay: number,
  maxDelay: number,
): number {
  const ceiling = Math.min(maxDelay, baseDelay * 2 ** attempt);
  const jittered = ceiling + Math.random() * Math.min(250, ceiling * 0.25);
  return Math.round(Math.min(maxDelay, jittered));
}
