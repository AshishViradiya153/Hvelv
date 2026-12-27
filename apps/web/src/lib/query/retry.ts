import { isAbortError, readErrorStatus } from "@/lib/api/clientErrors";

/** Client statuses the server may resolve on its own: timeout and rate limit. */
const RETRYABLE_CLIENT_STATUS = new Set([408, 429]);

/** Attempts after the first one. Three requests total, matching the default. */
const MAX_RETRIES = 2;

/** Whether a later attempt could get a different answer; 404/403 repeat exactly. */
function isRetryableStatus(status: number): boolean {
  if (status >= 500) return true;
  return RETRYABLE_CLIENT_STATUS.has(status);
}

/** Fetches must surface status: without it a 404 looks like a blip and retries unseen. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (isAbortError(error)) return false;

  const status = readErrorStatus(error);
  if (status !== undefined && !isRetryableStatus(status)) return false;

  return failureCount < MAX_RETRIES;
}
