import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";

import type {
  ViewsOverTime,
  ViewsOverTimeGranularity,
} from "@/features/analytics/shared/insights/viewsOverTime";
import { createJsonCache, DEFAULT_CACHE_TTL_SEC } from "@/lib/cache/jsonCache";

const pointSchema = z.object({
  bucket: z.string(),
  views: z.number(),
  visitors: z.number(),
  newVisitors: z.number(),
  returningVisitors: z.number(),
});

const valueSchema = z.object({
  series: z.array(pointSchema),
  granularity: z.enum(["day", "week", "month"]),
  totalViews: z.number(),
});

export interface ViewsCacheScope {
  organizationId: string;
  documentId: string;
  versionNumbers: readonly number[];
  since: Date;
  until: Date;
  granularity: ViewsOverTimeGranularity;
  timeZone: string;
  /** Viewer/verified/room filters are resolved from these into a scoped view-id list. */
  searchParams: URLSearchParams;
}

export function viewsOverTimeCacheKey(scope: ViewsCacheScope): string {
  const filters = JSON.stringify(
    [...scope.searchParams.entries()]
      .filter(([key]) => key !== "timezone")
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  const identity = createHash("sha256")
    .update(filters)
    .digest("hex")
    .slice(0, 16);
  return [
    "Hvelv:viewsOverTime:v1",
    scope.organizationId,
    scope.documentId,
    [...new Set(scope.versionNumbers)].sort((a, b) => a - b).join(","),
    scope.since.toISOString(),
    scope.until.toISOString(),
    scope.granularity,
    scope.timeZone,
    identity,
  ].join("|");
}

const cache = createJsonCache({
  ttlSec: DEFAULT_CACHE_TTL_SEC,
  schema: valueSchema,
});

export async function readViewsOverTime(
  key: string,
): Promise<ViewsOverTime | null> {
  return cache.read(key);
}

export async function writeViewsOverTime(
  key: string,
  value: ViewsOverTime,
): Promise<void> {
  try {
    await cache.write(key, value);
  } catch (error) {
    console.warn("Failed to cache views-over-time:", error);
  }
}
