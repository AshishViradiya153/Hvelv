import "server-only";

export function zipProgressPct(processed: number, total: number): number {
  if (total <= 0) return 0;
  const pct = Math.round((Math.max(0, processed) / total) * 100);
  return Math.min(100, Math.max(0, pct));
}

/** Every item for ≤50; then only when the rounded % changes. */
export function shouldReportZipProgress(
  processed: number,
  total: number,
): boolean {
  if (processed <= 0) return false;
  // 100% is written when the upload completes (the completion CAS), not when
  // the last entry is appended - the ZIP can still be uploading for minutes.
  if (processed >= total) return false;
  if (total <= 50) return true;
  const prev = zipProgressPct(processed - 1, total);
  const cur = zipProgressPct(processed, total);
  return cur !== prev;
}
