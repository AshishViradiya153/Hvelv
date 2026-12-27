"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

export interface ViewsCount {
  [linkId: string]: number;
}

const EMPTY_VIEWS_COUNT: ViewsCount = {};

const viewsCountSchema = z.record(z.string(), z.number());

type LinksViewsCountOptions = OrgScope & {
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  enabled?: boolean | undefined;
};

export default function useLinksViewsCount({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  documentId,
  dataRoomId,
  enabled = true,
}: LinksViewsCountOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });

  const viewsCountResponseSchema = z
    .object({ data: viewsCountSchema })
    .transform((v) => v.data);
  const queryEnabled =
    enabled &&
    Boolean(organizationSlug || organizationId) &&
    (documentId || dataRoomId);

  const key = useMemo(() => {
    if (!queryEnabled) return null;

    const params = new URLSearchParams();
    if (documentId) params.set("documentId", documentId);
    if (dataRoomId) params.set("dataRoomId", dataRoomId);

    return orgDataKey(
      `/api/v1/links/views-count?${params.toString()}`,
      organizationSlug,
      organizationId,
    );
  }, [queryEnabled, organizationSlug, organizationId, documentId, dataRoomId]);

  const { data, isFetching, isPending, error, refetch } = useQuery({
    ...apiQueryOptions<ViewsCount>(
      key,
      "hooks/query/content/useLinksViewsCount:key",
      (url, init) => fetcherSchema(url, viewsCountResponseSchema, init),
    ),
  });

  return {
    viewsCount: data ?? EMPTY_VIEWS_COUNT,
    isPending: Boolean(key) && isPending,
    isFetching,
    error,
    refetch,
  };
}
