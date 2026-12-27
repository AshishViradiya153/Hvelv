"use client";

import { useMemo } from "react";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { useCachedAnalytics } from "@/features/analytics/hooks/query/overview/useCachedAnalytics";
import {
  apiRowsToPageDuration,
  type CoreMetrics,
  type DocVersionAnalytics,
  type PageDuration,
} from "@/features/analytics/shared/utils/analytics.ts";
import { setScopeParams } from "@/features/analytics/shared/versions/versionAnalyticsParams.ts";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

type ExpandedAnalyticsOptions = OrgScope & {
  documentId: string;
  versionNumber: number;
  since?: number | undefined;
  until?: number | undefined;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
  enabled: boolean;
};

interface State {
  coreMetrics: CoreMetrics | null;
  pageDuration: PageDuration[];
  isPending: boolean;
  error: Error | null;
}

export default function useExpandedAnalytics({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  documentId,
  versionNumber,
  since,
  until,
  dataroomId,
  groupId,
  enabled,
}: ExpandedAnalyticsOptions): State {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const timeZone = useResolvedTimezone();

  const scope = useMemo(
    () => ({ organizationId, organizationSlug }),
    [organizationId, organizationSlug],
  );

  const url = useMemo(() => {
    const params = new URLSearchParams();
    setScopeParams(params, {
      since,
      until,
      timeZone,
      dataroomId,
      groupId,
    });
    const qs = params.toString();
    return orgDataKey(
      `/api/v1/documents/${documentId}/version/${versionNumber}/analytics${qs ? `?${qs}` : ""}`,
      organizationSlug,
      organizationId,
    );
  }, [
    organizationSlug,
    organizationId,
    documentId,
    versionNumber,
    since,
    until,
    dataroomId,
    groupId,
    timeZone,
  ]);

  const { data, isPending, error } = useCachedAnalytics<{
    data: DocVersionAnalytics;
  }>({
    queryKeyTag: "hooks/query/analytics/useExpandedAnalytics:key",
    url,
    family: "document-analytics",
    scope,
    enabled,
  });

  return useMemo(
    () => ({
      coreMetrics: data?.data.coreMetrics ?? null,
      pageDuration: apiRowsToPageDuration(data?.data.pageDuration ?? []),
      isPending,
      error,
    }),
    [data, isPending, error],
  );
}
