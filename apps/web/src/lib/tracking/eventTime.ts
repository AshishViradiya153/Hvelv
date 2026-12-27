const MAX_EVENT_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_CLOCK_SKEW_MS = 60 * 1000;

/** Client event time when plausible, else server clock; clamped at the view's creation floor so a proof
 * holder cannot backdate engagement before the view existed. */
export function boundedEventTime(
  value: number | string | undefined,
  nowMs: number = Date.now(),
  floorMs?: number | undefined,
): Date {
  const clientMs = typeof value === "string" ? Date.parse(value) : value;
  if (
    !clientMs ||
    !Number.isFinite(clientMs) ||
    clientMs < nowMs - MAX_EVENT_AGE_MS ||
    clientMs > nowMs + MAX_CLOCK_SKEW_MS
  ) {
    return new Date(nowMs);
  }
  if (floorMs !== undefined && clientMs < floorMs) {
    return new Date(floorMs);
  }
  return new Date(clientMs);
}
