"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type {
  ViewsOverTime,
  ViewsOverTimeGranularity,
} from "@/features/analytics/shared/insights/viewsOverTime";
import { setScopeParams } from "@/features/analytics/shared/versions/versionAnalyticsParams.ts";
import { encodeViewerEmails } from "@/features/analytics/shared/viewers/viewerFilterParams.ts";
import { setVerifiedParam } from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { fetcher } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";

type ViewsOverTimeOptions = OrgScope & {
  documentId: string;
  versionNumber: number;
  versionNumbers?: number[] | null | undefined;
  since?: number | undefined;
  until?: number | undefined;
  excludeInternal?: boolean | undefined;
  viewIds?: string[] | undefined;
  viewerEmails?: string[] | undefined;
  verifiedOnly?: boolean | undefined;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
  granularity: ViewsOverTimeGranularity;
  enabled?: boolean | undefined;
};

export default function useViewsOverTime({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  documentId,
  versionNumber,
  versionNumbers,
  since,
  until,
  excludeInternal = false,
  viewIds,
  viewerEmails,
  verifiedOnly,
  dataroomId,
  groupId,
  granularity,
  enabled = true,
}: ViewsOverTimeOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const timeZone = useResolvedTimezone();
  const versionsKey = [
    ...new Set(versionNumbers?.length ? versionNumbers : [versionNumber]),
  ]
    .sort((a, b) => a - b)
    .join(",");
  const versions = useMemo(
    () => versionsKey.split(",").map(Number),
    [versionsKey],
  );
  const queryEnabled =
    enabled && !!documentId && Boolean(organizationSlug || organizationId);

  const key = useMemo(() => {
    if (!queryEnabled) return null;

    const params = new URLSearchParams();
    setScopeParams(params, {
      since,
      until,
      excludeInternal,
      timeZone,
      dataroomId,
      groupId,
    });
    if (versions.length > 1) {
      params.append("versionNumbers", versions.join(","));
    }
    if (viewIds?.length) params.set("viewIds", viewIds.join(","));
    if (viewerEmails?.length)
      params.set("viewerEmails", encodeViewerEmails(viewerEmails));
    setVerifiedParam(
      params,
      !!verifiedOnly,
      QUERY_KEYS.documentAnalytics.verifiedOnly,
    );
    params.set("granularity", granularity);

    return orgDataKey(
      `/api/v1/documents/${documentId}/version/${versionNumber}/views-over-time?${params.toString()}`,
      organizationSlug,
      organizationId,
    );
  }, [
    queryEnabled,
    organizationSlug,
    organizationId,
    documentId,
    versionNumber,
    versions,
    since,
    until,
    excludeInternal,
    viewIds,
    viewerEmails,
    verifiedOnly,
    dataroomId,
    groupId,
    granularity,
    timeZone,
  ]);

  const { data, error, isPending, isFetching } = useQuery({
    ...apiQueryOptions<ViewsOverTime>(
      key,
      "hooks/query/analytics/useViewsOverTime:key",
      (url, init) =>
        fetcher<{ data: ViewsOverTime }>(url, init).then((r) => r.data),
    ),
    placeholderData: keepPreviousData<ViewsOverTime>(key),
  });

  return { series: data, isPending, isFetching, error };
}
