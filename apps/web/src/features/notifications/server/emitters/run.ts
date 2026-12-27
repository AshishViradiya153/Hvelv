import "server-only";

const ATTEMPTS = 5;
const BACKOFF_MS = [250, 1_000, 3_000, 8_000];

const FAILED = Symbol("notification.emit.failed");

/** Retry an emitter; resolves with its value or FAILED after the last attempt. */
async function withRetries<T>(
  label: string,
  run: () => Promise<T>,
): Promise<T | typeof FAILED> {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      if (attempt === ATTEMPTS) {
        console.error(
          JSON.stringify({
            event: "notification.emit.dropped",
            label,
            attempts: ATTEMPTS,
            error:
              error instanceof Error
                ? {
                    name: error.name,
                    message: error.message,
                    stack: error.stack,
                  }
                : String(error),
          }),
        );
        return FAILED;
      }
      await new Promise((resolve) =>
        setTimeout(resolve, BACKOFF_MS[attempt - 1] ?? 8_000),
      );
    }
  }
  return FAILED;
}

export async function emit(
  label: string,
  run: () => Promise<unknown>,
): Promise<boolean> {
  return (await withRetries(label, run)) !== FAILED;
}

/** Like `emit` but reports delivered rows: `0` is a no-op (keep markers), `null` failed (release). */
export async function emitCount(
  label: string,
  run: () => Promise<number>,
): Promise<number | null> {
  const result = await withRetries(label, run);
  return result === FAILED ? null : result;
}
