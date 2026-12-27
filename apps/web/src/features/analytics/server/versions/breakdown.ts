import "server-only";

import type { DB } from "@hvelv/db";

import { listExternalViewIds } from "@/features/analytics/server/versions/versionAnalytics";
import { parseVersionNumbers } from "@/features/analytics/server/versions/viewParams";
import {
  isEmptyScope,
  resolveViewIdsParam,
} from "@/features/analytics/server/viewers/viewerAnalytics";
import { readExcludeInternal } from "@/features/analytics/shared/versions/versionAnalyticsParams.ts";
import { fetchByViewIds } from "@/lib/tinybird/chunkedViewIds";
import { formatDateForTinybird } from "@/lib/utils/text/format";

export type VersionBreakdownInput = {
  dbClient: DB;
  organizationId: string;
  documentId: string;
  versionNumber: number;
  searchParams: URLSearchParams;
  since?: Date | undefined;
  until?: Date | undefined;
};

type VersionPipeOptions = {
  organizationId: string;
  documentId: string;
  versionNumber?: number | undefined;
  versionNumbers?: number[] | undefined;
  viewIds?: string[] | undefined;
  since?: string | undefined;
  until?: string | undefined;
};

export interface VersionBreakdownRow {
  /** One row may represent many views after the pipe groups them. */
  count?: number | undefined;
  device: string;
  browser: string;
  os: string;
}

export function roundPct(count: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((count / total) * 1000) / 10;
}

export async function fetchVersionBreakdownRows<Row>(
  input: VersionBreakdownInput,
  query: (params: VersionPipeOptions) => Promise<{ data: Row[] }>,
): Promise<Row[]> {
  const { dbClient, documentId, versionNumber, searchParams, since, until } =
    input;

  const excludeInternal = readExcludeInternal(searchParams);
  const versionsToValidate = parseVersionNumbers(searchParams, versionNumber);
  const periodEnd = until ?? new Date();

  let scopedViewIds = await resolveViewIdsParam(dbClient, {
    documentId,
    organizationId: input.organizationId,
    searchParams,
    since: since ?? undefined,
    until: periodEnd,
    excludeInternal,
    periodScopedBy: "event",
  });

  if (isEmptyScope(scopedViewIds)) return [];

  if (scopedViewIds === undefined && excludeInternal) {
    const externalViewIds = await listExternalViewIds(dbClient, {
      documentId,
      organizationId: input.organizationId,
      since: since ?? undefined,
      until: periodEnd,
      periodScopedBy: "event",
      excludeDownloadOnly: true,
    });
    if (externalViewIds.length === 0) return [];
    scopedViewIds = externalViewIds;
  }

  const baseParams = {
    organizationId: input.organizationId,
    documentId,
    ...(versionsToValidate.length > 1
      ? { versionNumbers: versionsToValidate }
      : { versionNumber: versionsToValidate[0] }),
    ...(since ? { since: formatDateForTinybird(since) } : {}),
    until: formatDateForTinybird(periodEnd),
  };

  return fetchByViewIds(scopedViewIds, (viewIds) =>
    query({
      ...baseParams,
      ...{ viewIds },
    }),
  );
}
