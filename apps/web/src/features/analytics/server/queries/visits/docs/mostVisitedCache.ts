import "server-only";

import { z } from "zod";

import { asDocumentId, documentIdSchema } from "@hvelv/shared/lib/ids";

import { createJsonCache } from "@/lib/cache/jsonCache";

import type { MostVisitedDocument } from "./mostVisited";

const MOST_VISITED_CACHE_TTL_SEC = 45;

export interface MostVisitedBase {
  documents: MostVisitedDocument[];
  totalUniqueVisitors: number;
  totalViews: number;
  totalDownloads: number;
  totalTimeSpentSeconds: number;
}

export interface MostVisitedCacheScope {
  organizationId: string;
  dataroomId: string;
  groupId?: string | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
}

const documentSchema = z.object({
  documentId: documentIdSchema,
  documentName: z.string(),
  documentType: z.string().nullable(),
  documentContentType: z.string().nullable(),
  views: z.number(),
  visitors: z.number(),
  downloads: z.number(),
  timeSpentTotalMs: z.number(),
  timeSpentAverageMs: z.number(),
  lastViewed: z.string().nullable(),
});

const metadataSchema = z.object({
  version: z.literal(1),
  generation: z.string().min(1),
  chunks: z.number().int().nonnegative().max(10_000),
  documents: z.number().int().nonnegative(),
  totalUniqueVisitors: z.number(),
  totalViews: z.number(),
  totalDownloads: z.number(),
  totalTimeSpentSeconds: z.number(),
});

type CacheDocument = z.infer<typeof documentSchema>;

export function mostVisitedCacheKey(input: MostVisitedCacheScope): string {
  const toIso = (date: Date | null | undefined): string =>
    date ? date.toISOString() : "";
  const scope = [
    input.organizationId,
    input.dataroomId,
    input.groupId ?? "",
    toIso(input.startDate),
    toIso(input.endDate),
  ].join("|");
  // v7: document rows carry explicit `*Ms` time fields.
  return `Hvelv:mostVisitedBase:v7:${scope}`;
}

function serializeDocument(document: MostVisitedDocument): CacheDocument {
  return {
    ...document,
    documentId: asDocumentId(document.documentId),
    lastViewed: document.lastViewed ? document.lastViewed.toISOString() : null,
  };
}

function deserializeDocument(document: CacheDocument): MostVisitedDocument {
  return {
    ...document,
    lastViewed: document.lastViewed ? new Date(document.lastViewed) : null,
  };
}

const cache = createJsonCache({
  ttlSec: MOST_VISITED_CACHE_TTL_SEC,
  chunking: {
    metadataSchema,
    chunkSchema: z.array(documentSchema),
  },
});

export async function readMostVisitedBase(
  key: string,
): Promise<MostVisitedBase | null> {
  const cached = await cache.read(key);
  if (!cached) return null;
  const { metadata, chunks } = cached;
  if (chunks.length !== metadata.documents) return null;
  return {
    documents: chunks.map(deserializeDocument),
    totalUniqueVisitors: metadata.totalUniqueVisitors,
    totalViews: metadata.totalViews,
    totalDownloads: metadata.totalDownloads,
    totalTimeSpentSeconds: metadata.totalTimeSpentSeconds,
  };
}

export async function writeMostVisitedBase(
  key: string,
  base: MostVisitedBase,
): Promise<void> {
  await cache.write(key, {
    chunks: base.documents.map(serializeDocument),
    metadata: ({ generation, chunks }) => ({
      version: 1,
      generation,
      chunks,
      documents: base.documents.length,
      totalUniqueVisitors: base.totalUniqueVisitors,
      totalViews: base.totalViews,
      totalDownloads: base.totalDownloads,
      totalTimeSpentSeconds: base.totalTimeSpentSeconds,
    }),
  });
}
