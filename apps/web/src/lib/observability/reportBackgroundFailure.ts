/** One shape for background side-effect failures; keep the request alive but observable. */
export function reportBackgroundFailure(
  label: string,
  error: unknown,
  context: Record<string, string | undefined> = {},
): void {
  const normalizedError =
    error instanceof Error
      ? error
      : new Error(`Non-Error thrown: ${String(error)}`);
  console.error(`[background] ${label} failed`, {
    error: normalizedError.message,
    errorName: normalizedError.name,
    stack: normalizedError.stack,
    cause:
      normalizedError.cause instanceof Error
        ? normalizedError.cause.message
        : normalizedError.cause,
    ...context,
  });
}
