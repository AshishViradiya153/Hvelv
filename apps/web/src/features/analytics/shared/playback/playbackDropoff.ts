/** Buckets are half-open: `[s, s + w)`. */

import { z } from "zod";

export interface PlaybackDropoffRow {
  startTime: number;
  versionNumber: number;
  uniqueViews: number;
  totalViews: number;
  bucketSize?: number | undefined;
}

export const playbackDropoffRowSchema = z.object({
  startTime: z.number(),
  versionNumber: z.number(),
  uniqueViews: z.number(),
  totalViews: z.number(),
  bucketSize: z.number().optional(),
});

const MIN_DROPOFF_BUCKET_SIZE = 1;
const MAX_DROPOFF_BUCKET_SIZE = 1800;

const DEFAULT_DROPOFF_BUCKET_SIZE = 5;

const DROPOFF_TARGET_POINTS = 120;

function niceCeil(value: number): number {
  const pow = 10 ** Math.floor(Math.log10(Math.max(1, value)));
  for (const mantissa of [1, 2, 5, 10]) {
    if (value <= mantissa * pow) return mantissa * pow;
  }
  return 10 * pow;
}

export function resolveBucketSize(
  documentLength: number | null | undefined,
): number {
  if (
    documentLength == null ||
    Number.isNaN(documentLength) ||
    documentLength <= 0 ||
    !Number.isFinite(documentLength)
  ) {
    return DEFAULT_DROPOFF_BUCKET_SIZE;
  }
  if (documentLength <= 60) return 1;
  if (documentLength <= 180) return 2;
  if (documentLength <= 600) return 5;
  if (documentLength <= 1800) return 15;
  const scaled = niceCeil(documentLength / DROPOFF_TARGET_POINTS);
  return Math.min(MAX_DROPOFF_BUCKET_SIZE, Math.max(30, Math.ceil(scaled)));
}

export function isValidBucketSize(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_DROPOFF_BUCKET_SIZE &&
    value <= MAX_DROPOFF_BUCKET_SIZE
  );
}

export function parseBucketSize(
  raw: string | null | undefined,
  fallback: number = DEFAULT_DROPOFF_BUCKET_SIZE,
): number {
  // The fallback is caller input too: never return an invalid bucket size.
  const safeFallback = isValidBucketSize(fallback)
    ? fallback
    : DEFAULT_DROPOFF_BUCKET_SIZE;
  if (raw == null || !/^\d+$/.test(raw.trim())) return safeFallback;
  const parsed = Number(raw.trim());
  return isValidBucketSize(parsed) ? parsed : safeFallback;
}

type DropoffMetricType = "unique_views" | "total_views";

interface DropoffDataKey {
  versionNumber: number;
  metricType: DropoffMetricType;
}

export interface DropoffTooltipValue extends DropoffDataKey {
  /** Value shown to the user: unique viewers, or unique viewers + replays. */
  count: number;
  starters: number;
  retentionPct: number;
}

const DROPOFF_DATA_KEY_RE = /^v(\d+)_(unique_views|total_views)$/;

/** Single definition of the chart data-key format. */
function parseDropoffDataKey(dataKey: string): DropoffDataKey | null {
  const found = DROPOFF_DATA_KEY_RE.exec(dataKey);
  if (!found) return null;
  const versionNumber = Number(found[1]);
  if (!Number.isSafeInteger(versionNumber) || versionNumber < 0) return null;
  return {
    versionNumber,
    metricType: found[2] as DropoffMetricType,
  };
}

/** Numbers reach tooltips as numbers or strings; anything else is zero. */
export function readNumericValue(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function computeDropoffTooltipValue({
  dataKey,
  value,
  payload,
  firstPoint,
}: {
  dataKey: string;
  value: unknown;
  payload: Readonly<Record<string, unknown>> | undefined;
  firstPoint: Readonly<Record<string, unknown>> | undefined;
}): DropoffTooltipValue | null {
  const parsed = parseDropoffDataKey(dataKey);
  if (!parsed) return null;

  const uniqueKey = `v${parsed.versionNumber}_unique_views`;
  const seriesValue = payload?.[dataKey] ?? value;
  const uniqueCount = readNumericValue(payload?.[uniqueKey]);
  const count =
    parsed.metricType === "total_views"
      ? uniqueCount + readNumericValue(seriesValue)
      : readNumericValue(seriesValue);

  const starters = Math.max(0, readNumericValue(firstPoint?.[uniqueKey]));
  return {
    ...parsed,
    count,
    starters,
    retentionPct: starters > 0 ? Math.round((count / starters) * 100) : 0,
  };
}

/** Chunked views have disjoint sets; bucket size keeps different spans apart. */
export function mergeDropoffRows<T extends PlaybackDropoffRow>(
  rows: readonly T[],
): T[] {
  const merged = new Map<string, T>();
  for (const row of rows) {
    const key = `${row.startTime}:${row.versionNumber}:${row.bucketSize ?? 0}`;
    const existing = merged.get(key);
    if (existing) {
      existing.uniqueViews += row.uniqueViews;
      existing.totalViews += row.totalViews;
    } else {
      merged.set(key, { ...row });
    }
  }
  return [...merged.values()].sort(
    (a, b) => a.versionNumber - b.versionNumber || a.startTime - b.startTime,
  );
}
