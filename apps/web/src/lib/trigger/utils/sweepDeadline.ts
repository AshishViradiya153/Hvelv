import "server-only";

/** True while a sweep is inside its time budget: `marginSec` is reserved
 * for final writes/flushes before the platform kills the run. Every sweep
 * names its own max duration; the guard shape is shared. */
export function withinSweepBudget(
  startedAt: number,
  maxDurationSec: number,
  marginSec = 30,
): boolean {
  return Date.now() - startedAt < (maxDurationSec - marginSec) * 1000;
}
