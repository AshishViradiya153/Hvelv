const BASE_MS = 2500;
const FAST_MS = 60_000;
/** Steady state for a watched room: slow, but still updating. */
const SETTLE_MS = 5 * 60 * 1000;
const FAST_ATTEMPTS = 8;

/** The delay grows while the room is empty, then settles at a slow check. */
export function emptyRoomPollDelay(attempt: number): number {
  if (attempt < FAST_ATTEMPTS) {
    return Math.min(BASE_MS * 2 ** attempt, FAST_MS);
  }
  return SETTLE_MS;
}
