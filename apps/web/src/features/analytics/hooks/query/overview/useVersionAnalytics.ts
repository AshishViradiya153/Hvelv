"use client";

import { useMemo } from "react";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { useCachedAnalytics } from "@/features/analytics/hooks/query/overview/useCachedAnalytics";
import {
  apiRowsToPageDuration,
  type DocVersionAnalytics,
  type PageDuration,
} from "@/features/analytics/shared/utils/analytics.ts";
import {
  resolveVersions,
  setScopeParams,
} from "@/features/analytics/shared/versions/versionAnalyticsParams.ts";
import { encodeViewerEmails } from "@/features/analytics/shared/viewers/viewerFilterParams.ts";
import { setVerifiedParam } from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

type VersionAnalyticsOptions = OrgScope & {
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

export default function useVersionAnalytics({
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
}: VersionAnalyticsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const versions = useMemo(
    () => resolveVersions(versionNumbers, versionNumber),
    [versionNumbers, versionNumber],
  );

  const primaryVersion = versions?.[0] ?? null;
  const timeZone = useResolvedTimezone();

  // The filter array is new on every refetch; follow content, not identity.
  const viewIdsKey = viewIds ? `[${viewIds.join(",")}]` : "undefined";
  // eslint-disable-next-line react-hooks/exhaustive-deps -- key encodes values
  const viewIdsRef = useMemo(() => viewIds, [viewIdsKey]);

  const scope = useMemo(
    () => ({ organizationId, organizationSlug }),
    [organizationId, organizationSlug],
  );

  const url = useMemo(() => {
    if (primaryVersion == null) return null;
    const params = new URLSearchParams();
    setScopeParams(params, {
      since,
      until,
      excludeInternal,
      timeZone,
      dataroomId,
      groupId,
    });
    if (versions && versions.length > 1) {
      params.set("versionNumbers", versions.join(","));
    }
    if (viewIdsRef?.length) params.set("viewIds", viewIdsRef.join(","));
    if (viewerEmails?.length)
      params.set("viewerEmails", encodeViewerEmails(viewerEmails));
    setVerifiedParam(
      params,
      !!verifiedOnly,
      QUERY_KEYS.documentAnalytics.verifiedOnly,
    );
    const qs = params.toString();
    return orgDataKey(
      `/api/v1/documents/${documentId}/version/${primaryVersion}/analytics${qs ? `?${qs}` : ""}`,
      organizationSlug,
      organizationId,
    );
  }, [
    organizationSlug,
    organizationId,
    documentId,
    primaryVersion,
    since,
    until,
    excludeInternal,
    versions,
    timeZone,
    dataroomId,
    groupId,
    viewIdsRef,
    viewerEmails,
    verifiedOnly,
  ]);

  const { data, isPending, error, updatedAt } = useCachedAnalytics<{
    data: DocVersionAnalytics;
  }>({
    queryKeyTag: "hooks/query/analytics/useVersionAnalytics:key",
    url,
    family: "document-analytics",
    scope,
    enabled: enabled && primaryVersion != null,
  });

  return useMemo(() => {
    const pageDuration: PageDuration[] = apiRowsToPageDuration(
      data?.data.pageDuration ?? [],
    );
    return {
      metrics: data?.data.coreMetrics ?? null,
      pageDuration,
      isPending,
      error,
      updatedAt,
    };
  }, [data, isPending, error, updatedAt]);
}
