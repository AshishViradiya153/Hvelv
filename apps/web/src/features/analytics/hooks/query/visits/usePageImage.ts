"use client";

import { useQuery } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { pageImagesResponseSchema } from "@/features/analytics/hooks/query/visits/usePreloadAdjacentPages";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";

export interface PageImageOptions {
  organizationSlug: string | null | undefined;
  organizationId?: string | null | undefined;
  documentId: string | null | undefined;
  pageNumber: number | null | undefined;
  versionNumber?: number | null | undefined;
  enabled?: boolean | undefined;
}

export function usePageImage({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  documentId,
  pageNumber,
  versionNumber,
  enabled = true,
}: PageImageOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const shouldFetch =
    enabled &&
    Boolean(organizationSlug || organizationId) &&
    documentId &&
    pageNumber !== null &&
    pageNumber !== undefined &&
    pageNumber > 0;

  const queryParams = new URLSearchParams({
    offset: String((pageNumber ?? 1) - 1),
    limit: "1",
    fields: "pagesOnly",
  });
  if (versionNumber !== null && versionNumber !== undefined) {
    queryParams.set("versionNumber", String(versionNumber));
  }

  const key = shouldFetch
    ? orgDataKey(
        `/api/v1/documents/${documentId}/pages?${queryParams.toString()}`,
        organizationSlug,
        organizationId,
      )
    : null;

  const { data, error, isPending } = useQuery({
    ...apiQueryOptions<{
      pages: Array<{ pageNumber: number; url: string | null }>;
    }>(key, "hooks/query/analytics/usePageImage:key", (url, init) =>
      fetcherSchema(url, pageImagesResponseSchema, init),
    ),
  });

  const imageUrl =
    data?.pages[0]?.url && data.pages[0].pageNumber === pageNumber
      ? data.pages[0].url
      : null;

  return {
    imageUrl,
    isPending: Boolean(key) && isPending,
    error,
  };
}
