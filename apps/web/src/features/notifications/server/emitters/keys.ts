const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Weekly re-nag bucket; stable within an epoch week, new bucket the next. */
export function overdueWeekKey(itemId: string, now: Date): string {
  return `task:overdue:${itemId}:w${Math.floor(now.getTime() / WEEK_MS)}`;
}
