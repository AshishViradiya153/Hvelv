import type { CoreMetrics } from "@/features/analytics/shared/utils/analytics.ts";
import { formatPercent } from "@/lib/utils/text/format";

export interface PlaybackMetricValues {
  views: string | null;
  completion: string | null;
  avgDuration: string | null;
  totalTime: string | null;
}

function finiteOrNull(value: number | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** `null` means unavailable; callers must never render it as zero. */
export function formatPlaybackMetricValues(
  metrics: Partial<CoreMetrics> | null | undefined,
  formatDurationSeconds: (seconds: number) => string,
): PlaybackMetricValues {
  if (!metrics) {
    return {
      views: null,
      completion: null,
      avgDuration: null,
      totalTime: null,
    };
  }

  const minutes = finiteOrNull(metrics.avgDurationMinutes);
  const avgSeconds =
    finiteOrNull(metrics.avgDurationSeconds) ??
    (minutes === null ? null : minutes * 60);

  const views = finiteOrNull(metrics.totalViews);
  const completion = finiteOrNull(metrics.avgCompletionPercentage);
  const totalTime = finiteOrNull(metrics.totalViewTimeSeconds);

  return {
    views: views?.toLocaleString() ?? null,
    completion: completion !== null ? formatPercent(completion) : null,
    avgDuration: avgSeconds !== null ? formatDurationSeconds(avgSeconds) : null,
    totalTime: totalTime !== null ? formatDurationSeconds(totalTime) : null,
  };
}
