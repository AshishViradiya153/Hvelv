/** True when the running attempt is the last one Trigger.dev will make.
 *  `maxAttempts` counts the first attempt; when the run context omits it,
 *  assume no retry rather than promising one that will never happen. */
export function isFinalAttempt(attempt: {
  number: number;
  maxAttempts?: number | null | undefined;
}): boolean {
  return attempt.number >= (attempt.maxAttempts ?? 1);
}
