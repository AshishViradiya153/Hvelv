import "server-only";

import { errorChainMessages } from "./pgDriverError";

/** Recognize pg pool acquire/timeout errors Drizzle wraps as "Failed query". */
export function isPoolAcquireError(error: unknown): boolean {
  const blob = errorChainMessages(error).join("\n").toLowerCase();
  return (
    blob.includes("timeout exceeded when trying to connect") ||
    blob.includes("connection terminated due to connection timeout") ||
    blob.includes("sorry, too many clients already") ||
    (blob.includes("timeout") && blob.includes("connect"))
  );
}

/** User-facing / per-file error when the pool could not grant a connection. */
function poolAcquireUserMessage(): string {
  return "Server is busy saving uploads - please retry this file in a moment";
}

export function mapPersistErrorMessage(error: unknown): string {
  if (isPoolAcquireError(error)) {
    return poolAcquireUserMessage();
  }
  return "We couldn't save your upload. Please retry.";
}
