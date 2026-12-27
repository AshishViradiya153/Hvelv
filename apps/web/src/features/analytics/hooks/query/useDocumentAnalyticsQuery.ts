"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ZodType } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import {
  resolveVersions,
  setScopeParams,
} from "@/features/analytics/shared/versions/versionAnalyticsParams.ts";
import { encodeViewerEmails } from "@/features/analytics/shared/viewers/viewerFilterParams.ts";
import { setVerifiedParam } from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { fetcher, fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";

/** Filter options shared by the document analytics query hooks. */
export type DocumentAnalyticsQueryOptions = OrgScope & {
  documentId: string;
  /** Single selected version; used when `versionNumbers` is absent. */
  versionNumber?: number | null | undefined;
  versionNumbers?: number[] | null | undefined;
  since?: number | undefined;
  until?: number | undefined;
  excludeInternal?: boolean | undefined;
  viewerEmails?: readonly string[] | undefined;
  verifiedOnly?: boolean | undefined;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
  enabled?: boolean | undefined;
};

export type DocumentAnalyticsEndpoint<TData = unknown> = {
  /** Path under `/api/v1/documents/{documentId}`; `{version}` is replaced by
   * the primary selected version. */
  path: string;
  queryKeyTag: string;
  /** Endpoint-specific params (bucketSize, granularity, linkId, search, ...). */
  extraParams?: Record<string, string | number | undefined> | undefined;
  /** Send `versionNumbers` even when one version is selected. */
  alwaysSendVersionNumbers?: boolean | undefined;
  /** Wire schema; when set, responses are validated instead of cast. */
  schema?: ZodType<TData> | undefined;
};

/** Org identity, versions and the org-scoped request URL for one document
 * analytics endpoint. Shared by the cached and plain query families. */
export function useDocumentAnalyticsRequest(
  options: DocumentAnalyticsQueryOptions,
  endpoint: DocumentAnalyticsEndpoint,
) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: options.organizationSlug,
    organizationId: options.organizationId,
  });
  const timeZone = useResolvedTimezone();
  const scope = useMemo(
    () => ({ organizationId, organizationSlug }),
    [organizationId, organizationSlug],
  );

  const versions = resolveVersions(
    options.versionNumbers,
    options.versionNumber ?? null,
  );
  const version = versions?.[0] ?? null;
  const versioned = endpoint.path.includes("{version}");
  const requiresVersions =
    versioned || endpoint.alwaysSendVersionNumbers === true;

  const enabled =
    options.enabled !== false &&
    Boolean(options.documentId) &&
    Boolean(organizationSlug || organizationId) &&
    (!requiresVersions || version !== null);

  if (!enabled) return { url: null, enabled, scope };

  const params = new URLSearchParams();
  setScopeParams(params, {
    since: options.since,
    until: options.until,
    excludeInternal: options.excludeInternal,
    timeZone,
    dataroomId: options.dataroomId,
    groupId: options.groupId,
  });
  if (
    versions !== null &&
    (endpoint.alwaysSendVersionNumbers || versions.length > 1)
  ) {
    params.append("versionNumbers", versions.join(","));
  }
  if (options.viewerEmails && options.viewerEmails.length > 0) {
    params.set("viewerEmails", encodeViewerEmails([...options.viewerEmails]));
  }
  if (options.verifiedOnly) {
    setVerifiedParam(params, true, QUERY_KEYS.documentAnalytics.verifiedOnly);
  }
  for (const [key, value] of Object.entries(endpoint.extraParams ?? {})) {
    if (value !== undefined) params.set(key, String(value));
  }
  const query = params.toString();
  const path = versioned
    ? endpoint.path.replace("{version}", String(version))
    : endpoint.path;
  const url = orgDataKey(
    `/api/v1/documents/${options.documentId}/${path}${query ? `?${query}` : ""}`,
    organizationSlug,
    organizationId,
  );
  return { url, enabled, scope };
}

/** Standard `useQuery` wrapper (placeholder data, pending state) for a
 * document analytics endpoint. */
export function useDocumentAnalyticsQuery<TData>(
  options: DocumentAnalyticsQueryOptions,
  endpoint: DocumentAnalyticsEndpoint<TData>,
) {
  const { url } = useDocumentAnalyticsRequest(options, endpoint);
  const schema = endpoint.schema;
  const load = schema
    ? (input: string, init?: RequestInit) => fetcherSchema(input, schema, init)
    : fetcher;
  const { data, error, isFetching, refetch } = useQuery({
    ...apiQueryOptions<TData>(url, endpoint.queryKeyTag, load),
    // TanStack's NonFunctionGuard cannot see through the unresolved generic,
    // so the helper's TData return is not provably non-callable here.
    placeholderData: keepPreviousData<TData>(url) as never,
  });
  return {
    data,
    error,
    isFetching,
    refetch,
    isPending: queryPending(url, data, error),
  };
}
