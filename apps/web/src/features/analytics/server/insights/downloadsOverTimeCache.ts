import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";

import type { DownloadsOverTime } from "@/features/analytics/shared/insights/downloadsOverTime";
import { createJsonCache, DEFAULT_CACHE_TTL_SEC } from "@/lib/cache/jsonCache";

const pointSchema = z.object({
  bucket: z.string(),
  downloads: z.number(),
  downloadActions: z.number(),
});

const valueSchema = z.object({
  series: z.array(pointSchema),
  granularity: z.enum(["day", "week", "month"]),
  totalDownloads: z.number(),
  totalActions: z.number(),
  truncated: z.boolean().optional(),
});

export interface DownloadsCacheScope {
  organizationId: string;
  documentId: string;
  versionNumbers: readonly number[];
  since: Date;
  until: Date;
  granularity: "day" | "week" | "month";
  timeZone: string;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
  linkId?: string | undefined;
  verifiedOnly?: boolean | undefined;
  excludeInternal?: boolean | undefined;
  viewerEmails?: readonly string[] | undefined;
}

export function downloadsCacheKey(scope: DownloadsCacheScope): string {
  const identity = createHash("sha256")
    .update(
      [
        [...new Set(scope.versionNumbers)].sort((a, b) => a - b).join(","),
        scope.dataroomId ?? "",
        scope.groupId ?? "",
        scope.linkId ?? "",
        scope.verifiedOnly ? "1" : "0",
        scope.excludeInternal ? "1" : "0",
        [...(scope.viewerEmails ?? [])].sort().join(","),
      ].join("|"),
    )
    .digest("hex")
    .slice(0, 16);
  return [
    "Hvelv:downloadsOverTime:v1",
    scope.organizationId,
    scope.documentId,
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

export async function readDownloadsOverTime(
  key: string,
): Promise<DownloadsOverTime | null> {
  return cache.read(key);
}

export async function writeDownloadsOverTime(
  key: string,
  value: DownloadsOverTime,
): Promise<void> {
  if (value.totalDownloads === 0 && value.totalActions === 0) return;
  try {
    await cache.write(key, value);
  } catch (error) {
    console.warn("Failed to cache downloads-over-time:", error);
  }
}
