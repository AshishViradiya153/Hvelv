import "server-only";

import { db } from "@hvelv/db";

import {
  completionCount,
  completionPct,
  getDocumentTypeFlags,
  NOT_MEASURED,
} from "@/features/analytics/shared/utils/analytics.ts";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { CHUNK_CONCURRENCY, chunkViewIds } from "@/lib/tinybird/chunkedViewIds";
import {
  getDocumentVisitsByView,
  getVideoVisitsByView,
} from "@/lib/tinybird/pipes";

export type VisitDuration = {
  sumDuration: number;
  uniqueDuration: number;
  uniquePagesCount?: number | undefined;
  /** Media watch time keyed by the version that was actually served. */
  versionUniqueDurations?: Map<number, number> | undefined;
};

export type DocVisitInput = {
  id: string;
  documentId: string;
  documentType: string | null;
  documentContentType: string | null;
};

export type DocVisitBatch = {
  durationMap: Map<string, VisitDuration>;
  viewVersions: Map<string, number | null>;
  mediaFlagMap: Map<string, boolean>;
  versionPages: Map<string, number | null>;
  versionLengths: Map<string, number | null>;
  versionSheets: Map<string, string[] | null>;
};

export type VisitMetricsIn = {
  isDownloadOnly: boolean;
  isMedia: boolean;
  isRoomOnly?: boolean | undefined;
  tinybirdData?: VisitDuration | undefined;
  versionNumber: number | null;
  documentId: string | null;
  documentType: string | null;
  documentContentType: string | null;
  documentPageCount: number | null;
  fallbackPageCount?: number | undefined;
  versionPages: Map<string, number | null>;
  versionLengths: Map<string, number | null>;
  versionSheets: Map<string, string[] | null>;
};

export type VisitMetrics = {
  viewDurationTotal: number;
  viewCompletionPercentage: number;
  versionNumber: number | null;
  versionPageCount: number | null;
  sheetNames: string[] | null;
  documentLength: number | null;
};

function isMediaDocument(
  documentType: string | null,
  documentContentType: string | null,
): boolean {
  return getDocumentTypeFlags(documentType, documentContentType).isAudioOrVideo;
}

function toVisitDuration(
  item: {
    sumDuration: number;
    uniqueDuration?: number | undefined;
    uniquePagesCount?: number | undefined;
  },
  includePages: boolean,
): VisitDuration {
  const data: VisitDuration = {
    sumDuration: item.sumDuration,
    uniqueDuration:
      typeof item.uniqueDuration === "number"
        ? item.uniqueDuration
        : item.sumDuration,
  };
  if (includePages && typeof item.uniquePagesCount === "number") {
    data.uniquePagesCount = item.uniquePagesCount;
  }
  return data;
}

/** Watch time adds; completion needs each version's own length. */
export function mergeVisitDuration(
  existing: VisitDuration | undefined,
  item: Parameters<typeof toVisitDuration>[0] & {
    versionNumber?: number | null | undefined;
  },
  includePages: boolean,
): VisitDuration {
  const incoming = toVisitDuration(item, includePages);
  const byVersion = new Map(existing?.versionUniqueDurations ?? []);
  if (!includePages && item.versionNumber != null) {
    const version = item.versionNumber;
    byVersion.set(
      version,
      (byVersion.get(version) ?? 0) + incoming.uniqueDuration,
    );
  }

  const merged: VisitDuration = {
    sumDuration: (existing?.sumDuration ?? 0) + incoming.sumDuration,
    uniqueDuration: (existing?.uniqueDuration ?? 0) + incoming.uniqueDuration,
  };
  if (byVersion.size > 0) merged.versionUniqueDurations = byVersion;
  if (includePages) {
    merged.uniquePagesCount = Math.max(
      existing?.uniquePagesCount ?? 0,
      incoming.uniquePagesCount ?? 0,
    );
  }
  return merged;
}

/** Furthest version number reached; null when the pipe reports none. */
export function mergeVersionNumber(
  existing: number | null | undefined,
  incoming: number | null | undefined,
): number | null {
  if (incoming == null) return existing ?? null;
  if (existing == null) return incoming;
  return Math.max(existing, incoming);
}

export async function fetchDocVisitMetrics(
  views: DocVisitInput[],
  options: {
    organizationId: string;
    since?: string | undefined;
    until?: string | undefined;
  },
): Promise<DocVisitBatch> {
  const durationMap = new Map<string, VisitDuration>();
  const viewVersions = new Map<string, number | null>();
  const mediaFlagMap = new Map<string, boolean>();
  const versionPages = new Map<string, number | null>();
  const versionLengths = new Map<string, number | null>();
  const versionSheets = new Map<string, string[] | null>();

  if (views.length === 0) {
    return {
      durationMap,
      viewVersions,
      mediaFlagMap,
      versionPages,
      versionLengths,
      versionSheets,
    };
  }

  const docGroups = new Map<string, { viewIds: string[]; isMedia: boolean }>();
  for (const view of views) {
    const isMedia = isMediaDocument(
      view.documentType,
      view.documentContentType,
    );
    mediaFlagMap.set(view.id, isMedia);

    const existing = docGroups.get(view.documentId);
    if (existing) {
      existing.viewIds.push(view.id);
    } else {
      docGroups.set(view.documentId, { viewIds: [view.id], isMedia });
    }
  }

  const analyticsViewIds = views.map((v) => v.id);
  const validIds = new Set(analyticsViewIds);
  const { since, until } = options;

  // The metrics are asked for by view, not by document: the projection is
  // sorted by the view, so a page of visits is one range scan over its views.
  type RawVisitDuration = {
    viewId: string;
    sumDuration: number;
    uniquePagesCount?: number | undefined;
    uniqueDuration?: number | undefined;
    versionNumber?: number | undefined;
  };
  const rangeParams = {
    ...(since && { since }),
    ...(until && { until }),
  };

  const mediaViewIds: string[] = [];
  const documentViewIds: string[] = [];
  for (const group of docGroups.values()) {
    (group.isMedia ? mediaViewIds : documentViewIds).push(...group.viewIds);
  }

  const fetchAll = async <TRow extends RawVisitDuration>(
    viewIds: string[],
    fetch: (chunk: string[]) => Promise<TRow[]>,
  ): Promise<{ rows: TRow[]; measured: string[] }> => {
    if (viewIds.length === 0) {
      return { rows: [], measured: [] };
    }
    const chunks = chunkViewIds(viewIds);
    const results = await mapWithConcurrency(
      chunks,
      CHUNK_CONCURRENCY,
      async (chunk) => {
        try {
          const response = await fetch(chunk);
          return { chunk, rows: response };
        } catch (error) {
          console.error("Failed to get visit metrics from Tinybird:", error);
          throw error;
        }
      },
    );
    return {
      rows: results.flatMap((result) => result.rows),
      measured: results.flatMap((result) => result.chunk),
    };
  };

  const mediaResult = await fetchAll(mediaViewIds, async (chunk) => {
    const response = await getVideoVisitsByView({
      organizationId: options.organizationId,
      viewIds: chunk,
      ...rangeParams,
    });
    return response.data;
  });
  const documentResult = await fetchAll(documentViewIds, async (chunk) => {
    const response = await getDocumentVisitsByView({
      organizationId: options.organizationId,
      viewIds: chunk,
      ...rangeParams,
    });
    return response.data;
  });

  for (const [rows, isMedia] of [
    [mediaResult.rows, true],
    [documentResult.rows, false],
  ] as const) {
    for (const item of rows) {
      if (!validIds.has(item.viewId)) continue;
      durationMap.set(
        item.viewId,
        mergeVisitDuration(durationMap.get(item.viewId), item, !isMedia),
      );
      viewVersions.set(
        item.viewId,
        mergeVersionNumber(
          viewVersions.get(item.viewId),
          "versionNumber" in item && item.versionNumber !== undefined
            ? item.versionNumber
            : null,
        ),
      );
    }
  }

  for (const viewId of [...mediaResult.measured, ...documentResult.measured]) {
    if (durationMap.has(viewId)) continue;
    durationMap.set(viewId, { sumDuration: 0, uniqueDuration: 0 });
  }

  // A visit whose event carries no version stays unknown. Backfilling it with
  // the current primary would relabel history whenever a version is uploaded.

  const versionNumsByDoc = new Map<string, Set<number>>();
  for (const view of views) {
    const versions = [
      viewVersions.get(view.id),
      ...(durationMap.get(view.id)?.versionUniqueDurations?.keys() ?? []),
    ];
    let existing = versionNumsByDoc.get(view.documentId);
    for (const versionNumber of versions) {
      if (versionNumber == null) continue;
      if (!existing) {
        existing = new Set<number>();
        versionNumsByDoc.set(view.documentId, existing);
      }
      existing.add(versionNumber);
    }
  }

  if (versionNumsByDoc.size > 0) {
    const allDocIds = Array.from(versionNumsByDoc.keys());
    const allVersionNums = [
      ...new Set(
        Array.from(versionNumsByDoc.values()).flatMap((set) => Array.from(set)),
      ),
    ];
    const versionRows = await db.query.DocumentVersion.findMany({
      where: {
        documentId: { in: allDocIds },
        versionNumber: { in: allVersionNums },
        document: { organizationId: options.organizationId },
      },
      columns: {
        documentId: true,
        versionNumber: true,
        pageCount: true,
        length: true,
        sheetsName: true,
      },
    });

    for (const ver of versionRows) {
      const key = `${ver.documentId}:${ver.versionNumber}`;
      versionPages.set(key, ver.pageCount);
      versionLengths.set(key, ver.length);
      versionSheets.set(
        key,
        (ver.sheetsName?.length ?? 0) > 0 ? ver.sheetsName : null,
      );
    }
  }

  return {
    durationMap,
    viewVersions,
    mediaFlagMap,
    versionPages,
    versionLengths,
    versionSheets,
  };
}

export function computeVisitMetrics(input: VisitMetricsIn): VisitMetrics {
  const {
    isDownloadOnly,
    isMedia,
    isRoomOnly = false,
    tinybirdData,
    versionNumber: rawVersionNumber,
    documentId,
    documentType,
    documentContentType,
    documentPageCount,
    fallbackPageCount,
    versionPages,
    versionLengths,
    versionSheets,
  } = input;

  if (isRoomOnly) {
    return {
      viewDurationTotal: -1,
      viewCompletionPercentage: -1,
      versionNumber: null,
      versionPageCount: null,
      sheetNames: null,
      documentLength: null,
    };
  }

  const versionNumber = isDownloadOnly ? null : rawVersionNumber;
  const verKey =
    versionNumber != null && documentId
      ? `${documentId}:${versionNumber}`
      : null;
  const versionPageCount = verKey ? (versionPages.get(verKey) ?? null) : null;
  const sheetNames = verKey ? (versionSheets.get(verKey) ?? null) : null;
  const documentLength = verKey ? (versionLengths.get(verKey) ?? null) : null;

  const measured = tinybirdData !== undefined;

  const viewDurationTotal = isDownloadOnly
    ? 0
    : !measured
      ? NOT_MEASURED
      : isMedia
        ? tinybirdData.uniqueDuration
        : tinybirdData.sumDuration;

  const uniqueDuration = isDownloadOnly
    ? 0
    : (tinybirdData?.uniqueDuration ?? 0);
  const uniquePages = isDownloadOnly
    ? 0
    : (tinybirdData?.uniquePagesCount ?? 0);

  let viewCompletionPercentage = 0;
  if (!isDownloadOnly && !measured) {
    viewCompletionPercentage = NOT_MEASURED;
  } else if (!isDownloadOnly) {
    if (isMedia) {
      const percentages = Array.from(
        tinybirdData?.versionUniqueDurations ?? [],
      ).flatMap(([version, durationMs]) => {
        const length = versionLengths.get(`${documentId}:${version}`);
        return length != null && length > 0
          ? [completionPct(durationMs / 1000, length)]
          : [];
      });
      viewCompletionPercentage =
        percentages.length > 0
          ? Math.max(...percentages)
          : documentLength != null && documentLength > 0
            ? completionPct(uniqueDuration / 1000, documentLength)
            : NOT_MEASURED;
    } else {
      const flags = getDocumentTypeFlags(documentType, documentContentType);
      const totalCount = completionCount(
        flags,
        sheetNames,
        versionPageCount,
        documentPageCount ?? fallbackPageCount ?? null,
      );
      viewCompletionPercentage =
        totalCount > 0 ? completionPct(uniquePages, totalCount) : NOT_MEASURED;
    }
  }

  return {
    viewDurationTotal,
    viewCompletionPercentage,
    versionNumber,
    versionPageCount,
    sheetNames,
    documentLength,
  };
}
