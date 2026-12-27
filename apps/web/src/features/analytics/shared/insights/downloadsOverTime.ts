import { z } from "zod";

import {
  VIEW_GRANULARITIES,
  type ViewsOverTimeGranularity,
} from "./viewsOverTime";

export interface DownloadsOverTimePoint {
  bucket: string;
  downloads: number;
  downloadActions: number;
}

export interface DownloadsOverTime {
  series: DownloadsOverTimePoint[];
  granularity: ViewsOverTimeGranularity;
  totalDownloads: number;
  totalActions: number;
  truncated?: boolean | undefined;
}

export const downloadsOverTimeSchema = z.object({
  series: z.array(
    z.object({
      bucket: z.string(),
      downloads: z.number(),
      downloadActions: z.number(),
    }),
  ),
  granularity: z.enum(VIEW_GRANULARITIES),
  totalDownloads: z.number(),
  totalActions: z.number(),
  truncated: z.boolean().optional(),
});

/** Zero-fill missing intervals so the area chart shows gaps as zeros. */
export function fillDownloadBuckets(
  labels: string[],
  rows: readonly DownloadsOverTimePoint[],
): DownloadsOverTimePoint[] {
  const byBucket = new Map(rows.map((row) => [row.bucket, row]));
  const points = labels.map((bucket) => ({
    bucket,
    downloads: byBucket.get(bucket)?.downloads ?? 0,
    downloadActions: byBucket.get(bucket)?.downloadActions ?? 0,
  }));
  const known = new Set(labels);
  for (const row of rows) {
    if (!known.has(row.bucket)) points.push(row);
  }
  return points.sort((a, b) => a.bucket.localeCompare(b.bucket));
}
