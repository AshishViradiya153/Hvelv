"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { Collect } from "@/features/analytics/server/queries/visits/visitors/getCollectVisits";
import { visitUploadSchema } from "@/features/analytics/shared/dataroom/reads/analyticsClient";
import { appendVisitParams } from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { cvVerifiedKey } from "@/lib/constants/tableQueryKeys";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";

const EMPTY_COLLECT_VISITS: Collect["visits"] = [];

const collectVisitsSchema = z.object({
  visits: z.array(
    z.object({
      viewId: z.string(),
      viewedAt: z.coerce.date(),
      viewerName: z.string().nullable(),
      viewerEmail: z.string().nullable(),
      viewerId: z.string().nullable(),
      isEmailVerified: z.boolean(),
      isInternal: z.boolean(),
      isAgreementAccepted: z.boolean(),
      linkId: z.string(),
      linkName: z.string().nullable(),
      uploadCount: z.number(),
      uploads: z.array(visitUploadSchema),
    }),
  ),
  total: z.number(),
  pageCount: z.number(),
  servedPage: z.number(),
  cursor: z
    .object({ viewedAt: z.coerce.date(), viewId: z.string() })
    .optional(),
  hasMore: z.boolean().optional(),
});

const collectVisitsResponseSchema = z
  .object({ data: collectVisitsSchema })
  .transform((v) => v.data);

type CollectVisitsOptions = OrgScope & {
  linkId?: string | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  since?: number | undefined;
  until?: number | undefined;
  verifiedOnly?: boolean | undefined;
  viewer?: string | undefined;
  sort?: string | undefined;
  enabled?: boolean | undefined;
  refreshInterval?: number | undefined;
};

export default function useCollectVisits({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  linkId,
  page = 1,
  perPage = 10,
  since,
  until,
  verifiedOnly = false,
  viewer,
  sort,
  enabled = true,
  refreshInterval,
}: CollectVisitsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const on = enabled && Boolean(organizationSlug || organizationId);

  const timeZone = useResolvedTimezone();

  const params = new URLSearchParams();
  params.set("timezone", timeZone);
  appendVisitParams(params, {
    page,
    perPage,
    since,
    until,
    verifiedOnly,
    verifiedKey: cvVerifiedKey(linkId),
    viewer,
    sort,
  });

  const url = linkId
    ? `/api/v1/links/${linkId}/collect-visits?${params.toString()}`
    : `/api/v1/collect-visits?${params.toString()}`;

  const key = on ? orgDataKey(url, organizationSlug, organizationId) : null;

  const { data, error, isFetching, isPlaceholderData, refetch } = useQuery({
    ...apiQueryOptions<Collect>(
      key,
      "hooks/query/analytics/useCollectVisits:key",
      (url, init) => fetcherSchema(url, collectVisitsResponseSchema, init),
    ),
    placeholderData: keepPreviousData<Collect>(key),
    refetchInterval:
      on && refreshInterval !== undefined ? refreshInterval : false,
  });

  return {
    visits: data?.visits ?? EMPTY_COLLECT_VISITS,
    total: data?.total ?? 0,
    pageCount: data?.pageCount ?? 0,
    servedPage: data?.servedPage,
    isPlaceholderData,
    isPending: queryPending(key, data, error),
    isFetching,
    error,
    refetch,
  };
}
