import { sleep } from "@hvelv/shared/lib/abort";

export type RetryOptions = {
  label: string;
  /** Total attempts, including the first. */
  attempts?: number | undefined;
  baseDelayMs?: number | undefined;
  maxDelayMs?: number | undefined;
  shouldRetry?: ((error: unknown) => boolean) | undefined;
  context?: Record<string, unknown> | undefined;
  tags?: Record<string, string> | undefined;
};

export type RetryOutcome<T> =
  { ok: true; value: T } | { ok: false; error: unknown };

export async function assertRetried<T>(
  operation: () => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const result = await withRetry(operation, options);
  if (!result.ok) {
    throw result.error instanceof Error
      ? result.error
      : new Error(`${options.label} failed after retries`);
  }
  return result.value;
}

function reportFailure(error: unknown, options: RetryOptions): void {
  console.error(`[retry] "${options.label}" failed after retries:`, error);
}

const TRANSIENT =
  /ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|EPIPE|UND_ERR|fetch failed|socket hang up|timed out|429|502|503|504/i;

function isTransientError(error: unknown): boolean {
  if (
    error instanceof TypeError ||
    error instanceof RangeError ||
    error instanceof SyntaxError
  ) {
    return error instanceof Error && /fetch/i.test(error.message);
  }
  if (error instanceof Error) return TRANSIENT.test(error.message);
  return false;
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions,
): Promise<RetryOutcome<T>> {
  const attempts = Math.max(1, options.attempts ?? 3);
  const baseDelayMs = options.baseDelayMs ?? 100;
  const maxDelayMs = options.maxDelayMs ?? 1_000;
  const shouldRetry = options.shouldRetry ?? isTransientError;

  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return { ok: true, value: await operation() };
    } catch (error) {
      lastError = error;
      if (attempt === attempts || !shouldRetry(error)) break;

      const delay = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const jittered = Math.max(1, delay / 2 + Math.random() * (delay / 2));
      await sleep(jittered);
    }
  }

  reportFailure(lastError, options);
  return { ok: false, error: lastError };
}
