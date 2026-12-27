import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";

import { createJsonCache, DEFAULT_CACHE_TTL_SEC } from "@/lib/cache/jsonCache";

import type { RecentVisits } from "./recentVisits";

const uploadSchema = z.object({
  documentId: z.string(),
  name: z.string(),
  folderCrumbs: z.array(z.object({ id: z.string(), name: z.string() })),
  dataRoomId: z.string().nullable(),
  type: z.string().nullable(),
  contentType: z.string().nullable(),
  uploadedAt: z.string(),
  uploadedByEmail: z.string().nullable(),
});

const visitSchema = z.object({
  viewId: z.string(),
  viewerId: z.string().nullable(),
  viewerName: z.string().nullable(),
  viewerEmail: z.string().nullable(),
  linkId: z.string().nullable(),
  isEmailVerified: z.boolean(),
  isInternal: z.boolean(),
  isAgreementAccepted: z.boolean(),
  documentsVisited: z.number(),
  documentIds: z.array(z.string()),
  downloads: z.number(),
  uploadCount: z.number(),
  uploads: z.array(uploadSchema),
  firstVisited: z.string(),
  lastVisited: z.string(),
});

const valueSchema = z.object({
  visits: z.array(visitSchema),
  asOf: z.string(),
  total: z.number(),
  pageCount: z.number(),
  servedPage: z.number(),
  totalDownloads: z.number(),
  totalUploads: z.number(),
  uniqueViewers: z.number(),
  totalDocumentsVisited: z.number(),
  nextCursor: z.string().optional(),
});

type CachedRecentVisits = z.infer<typeof valueSchema>;

export interface RecentVisitsCacheScope {
  organizationId: string;
  dataroomId: string;
  groupId?: string | undefined;
  linkId?: string | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  verifiedOnly?: boolean | undefined;
  viewers?: readonly string[] | undefined;
  sortId: string;
  sortDesc: boolean;
  perPage: number;
  page: number;
  cursor?: string | undefined;
  includeAggregates: boolean;
}

/** Excludes asOf (value carries its snapshot); viewer emails hashed, never in keys. */
export function recentVisitsCacheKey(scope: RecentVisitsCacheScope): string {
  const identity = createHash("sha256")
    .update(
      JSON.stringify({
        o: scope.organizationId,
        r: scope.dataroomId,
        g: scope.groupId ?? "",
        l: scope.linkId ?? "",
        s: scope.startDate?.toISOString() ?? "",
        e: scope.endDate?.toISOString() ?? "",
        v: scope.verifiedOnly === true,
        viewers: [...(scope.viewers ?? [])].sort(),
        sort: scope.sortId,
        desc: scope.sortDesc,
        pp: scope.perPage,
        pg: scope.page,
        cursor: scope.cursor ?? "",
        agg: scope.includeAggregates,
      }),
    )
    .digest("hex");
  return `Hvelv:recentVisits:v1:${identity}`;
}

function toCached(value: RecentVisits): CachedRecentVisits {
  return {
    ...value,
    visits: value.visits.map((visit) => ({
      ...visit,
      firstVisited: visit.firstVisited.toISOString(),
      lastVisited: visit.lastVisited.toISOString(),
      uploads: visit.uploads.map((upload) => ({
        ...upload,
        uploadedAt: upload.uploadedAt.toISOString(),
      })),
    })),
  };
}

function fromCached(value: CachedRecentVisits): RecentVisits {
  return {
    ...value,
    visits: value.visits.map((visit) => ({
      ...visit,
      firstVisited: new Date(visit.firstVisited),
      lastVisited: new Date(visit.lastVisited),
      uploads: visit.uploads.map((upload) => ({
        ...upload,
        uploadedAt: new Date(upload.uploadedAt),
      })),
    })),
  };
}

const cache = createJsonCache({
  ttlSec: DEFAULT_CACHE_TTL_SEC,
  schema: valueSchema,
});

export async function readRecentVisits(
  key: string,
): Promise<RecentVisits | null> {
  const cached = await cache.read(key);
  return cached ? fromCached(cached) : null;
}

export async function writeRecentVisits(
  key: string,
  value: RecentVisits,
): Promise<void> {
  try {
    await cache.write(key, toCached(value));
  } catch (error) {
    console.warn("Failed to cache recent visits:", error);
  }
}
