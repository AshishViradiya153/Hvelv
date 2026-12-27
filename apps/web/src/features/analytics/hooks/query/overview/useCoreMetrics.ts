"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { CoreMetrics } from "@/features/analytics/shared/utils/analytics.ts";
import {
  resolveVersions,
  setScopeParams,
} from "@/features/analytics/shared/versions/versionAnalyticsParams.ts";
import { encodeViewerEmails } from "@/features/analytics/shared/viewers/viewerFilterParams.ts";
import { setVerifiedParam } from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { fetcher } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

type CoreMetricsOptions = OrgScope & {
  documentId: string;
  versionNumber: number | null;
  versionNumbers?: number[] | null | undefined;
  since?: number | undefined;
  until?: number | undefined;
  excludeInternal?: boolean | undefined;
  viewIds?: string[] | undefined;
  viewerEmails?: string[] | undefined;
  verifiedOnly?: boolean | undefined;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
  enabled?: boolean | undefined;
};

export default function useCoreMetrics({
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
  enabled = true,
}: CoreMetricsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const versions = useMemo(
    () => resolveVersions(versionNumbers, versionNumber),
    [versionNumbers, versionNumber],
  );

  const queryEnabled =
    enabled &&
    !!documentId &&
    Boolean(organizationSlug || organizationId) &&
    versions !== null &&
    versions.length > 0;

  const timeZone = useResolvedTimezone();

  const key = useMemo(() => {
    if (!queryEnabled || !versions[0]) return null;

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

    return orgDataKey(
      `/api/v1/documents/${documentId}/version/${versions[0]}/core-metrics?${params.toString()}`,
      organizationSlug,
      organizationId,
    );
  }, [
    queryEnabled,
    organizationSlug,
    organizationId,
    documentId,
    versions,
    since,
    until,
    excludeInternal,
    viewIds,
    viewerEmails,
    verifiedOnly,
    dataroomId,
    groupId,
    timeZone,
  ]);

  const { data, error, isPending } = useQuery({
    ...apiQueryOptions<CoreMetrics>(
      key,
      "hooks/query/analytics/useCoreMetrics:key",
      (url, init) =>
        fetcher<{ data: CoreMetrics }>(url, init).then((r) => r.data),
    ),
  });

  return {
    metrics: data,
    isPending,
    error,
  };
}
