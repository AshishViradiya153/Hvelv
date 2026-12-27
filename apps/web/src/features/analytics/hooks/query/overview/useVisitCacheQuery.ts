import { skipToken, useQuery } from "@tanstack/react-query";
import { z, type ZodType } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { setTimezoneParam } from "@/features/analytics/shared/versions/versionAnalyticsParams.ts";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import {
  VIEW_CLOSED_AFTER_MS,
  VISIT_CACHE_REFRESH_MS,
} from "@/lib/constants/cache";
import { planCache } from "@/lib/indexeddb/cache";
import { loadForClientCache } from "@/lib/indexeddb/load";
import { fetchWithClientCache } from "@/lib/indexeddb/revalidate";
import { disabledQueryKey, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

type VisitCacheEndpoint = "page-duration" | "link-clicks" | "playback-segments";

const EMPTY_ROWS: never[] = [];

type VisitCacheQueryOptions<T> = OrgScope & {
  viewId: string;
  endpoint: VisitCacheEndpoint;
  extraParams?: Record<string, string | number | undefined | null> | undefined;
  viewedAt?: Date | string | null | undefined;
  enabled?: boolean | undefined;
  queryKeyTag: string;
  /** Row schema; when set, `{ data }` envelopes are validated. */
  schema?: ZodType<T> | undefined;
};

/** Polling cadence for an open view, not a cache policy: reuse is the server's to decide. */
function isViewOpen(viewedAt: Date | string | null | undefined): boolean {
  if (!viewedAt) return false;
  const ms = new Date(viewedAt).getTime();
  if (Number.isNaN(ms)) return false;
  return Date.now() - ms < VIEW_CLOSED_AFTER_MS;
}

export function useVisitCacheQuery<T>({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  viewId,
  endpoint,
  extraParams,
  viewedAt,
  enabled = true,
  queryKeyTag,
  schema,
}: VisitCacheQueryOptions<T>) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const timeZone = useResolvedTimezone();
  const queryEnabled =
    enabled && !!viewId && Boolean(organizationSlug || organizationId);

  const params = new URLSearchParams();
  if (extraParams) {
    for (const [k, v] of Object.entries(extraParams)) {
      if (v !== undefined && v !== null && v !== "") {
        params.append(k, String(v));
      }
    }
  }

  setTimezoneParam(params, timeZone);

  const key = queryEnabled
    ? orgDataKey(
        `/api/v1/visits/${viewId}/${endpoint}?${params.toString()}`,
        organizationSlug,
        organizationId,
      )
    : null;

  const isPlaybackOrDuration =
    endpoint === "page-duration" || endpoint === "playback-segments";

  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- schema is not query identity
  const { data, error } = useQuery<{ data: T[] }>({
    queryKey: key
      ? [key, organizationId ?? "", organizationSlug ?? ""]
      : disabledQueryKey(queryKeyTag),
    queryFn: key
      ? ({ signal }) => {
          const handle = planCache({
            url: key,
            scope: { organizationId, organizationSlug },
          });
          return fetchWithClientCache<{ data: T[] }>({
            handle,
            family: "visit-analytics",
            signal,
            load: (init) =>
              loadForClientCache<{ data: T[] }>(
                key,
                init,
                schema ? z.object({ data: z.array(schema) }) : undefined,
              ),
          });
        }
      : skipToken,
    ...(isPlaybackOrDuration
      ? {
          refetchInterval: isViewOpen(viewedAt)
            ? VISIT_CACHE_REFRESH_MS
            : false,
        }
      : {}),
  });

  return {
    data: data?.data ?? EMPTY_ROWS,
    isPending: queryPending(key, data, error),
    error,
    key,
  };
}
