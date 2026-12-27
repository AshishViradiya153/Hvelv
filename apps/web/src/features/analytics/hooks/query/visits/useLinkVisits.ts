"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { LinkVisits } from "@/features/analytics/server/queries/visits/visitors/getLinkVisits";
import { setTimezoneParam } from "@/features/analytics/shared/versions/versionAnalyticsParams.ts";
import { appendVisitParams } from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";

const EMPTY_VISITS: LinkVisits["visits"] = [];

const linkVisitsSchema = z.object({
  visits: z.array(
    z.object({
      id: z.string(),
      viewDurationTotal: z.number(),
      viewCompletionPercentage: z.number(),
      viewedAt: z.coerce.date(),
      viewId: z.string(),
      viewerId: z.string().nullable(),
      viewerName: z.string().nullable(),
      viewerEmail: z.string().nullable(),
      isEmailVerified: z.boolean(),
      isInternal: z.boolean(),
      isAgreementAccepted: z.boolean(),
      documentId: z.string().nullable(),
      documentName: z.string().nullable(),
      documentPageCount: z.number().nullable(),
      documentType: z.string().nullable(),
      documentContentType: z.string().nullable(),
      documentLength: z.number().nullable(),
      versionNumber: z.number().nullable(),
      versionPageCount: z.number().nullable(),
      sheetNames: z.array(z.string()).nullable(),
      dataRoomId: z.string().nullable(),
      isDownloadOnly: z.boolean(),
      downloadedAt: z.coerce.date().nullable(),
      hasCustomFieldResponse: z.boolean(),
    }),
  ),
  total: z.number(),
  pageCount: z.number(),
  servedPage: z.number(),
  hasMultipleDocuments: z.boolean(),
  hasMore: z.boolean().optional(),
  cursor: z
    .object({ viewedAt: z.coerce.date(), viewId: z.string() })
    .optional(),
});

const linkVisitsResponseSchema = z
  .object({ data: linkVisitsSchema })
  .transform((v) => v.data);

type LinkVisitsOptions = OrgScope & {
  linkId: string;
  page?: number | undefined;
  perPage?: number | undefined;
  since?: number | undefined;
  until?: number | undefined;
  verifiedOnly?: boolean | undefined;
  verifiedParamKey?: string | undefined;
  viewer?: string | undefined;
  enabled?: boolean | undefined;
  refreshInterval?: number | undefined;
};

export default function useLinkVisits({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  linkId,
  page = 1,
  perPage = 10,
  since,
  until,
  verifiedOnly = false,
  verifiedParamKey,
  viewer,
  enabled = true,
  refreshInterval,
}: LinkVisitsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled && !!linkId && Boolean(organizationSlug || organizationId);
  const timeZone = useResolvedTimezone();

  const params = new URLSearchParams();
  appendVisitParams(params, {
    page,
    perPage,
    since,
    until,
    verifiedOnly,
    verifiedKey: verifiedParamKey,
    viewer,
  });
  setTimezoneParam(params, timeZone);

  const key = queryEnabled
    ? orgDataKey(
        `/api/v1/links/${linkId}/visits?${params.toString()}`,
        organizationSlug,
        organizationId,
      )
    : null;

  const { data, error, isPending, isFetching, isPlaceholderData, refetch } =
    useQuery({
      ...apiQueryOptions<LinkVisits>(
        key,
        "hooks/query/analytics/useLinkVisits:key",
        (url, init) => fetcherSchema(url, linkVisitsResponseSchema, init),
      ),
      placeholderData: keepPreviousData<LinkVisits>(key),
      refetchInterval:
        queryEnabled && refreshInterval !== undefined ? refreshInterval : false,
    });

  return {
    visits: data?.visits ?? EMPTY_VISITS,
    total: data?.total ?? 0,
    pageCount: data?.pageCount ?? 0,
    servedPage: data?.servedPage,
    isPlaceholderData,
    hasMultipleDocuments: data?.hasMultipleDocuments ?? false,
    isPending: queryEnabled && isPending,
    isFetching: queryEnabled && isFetching,
    error,
    refetch: queryEnabled ? refetch : () => Promise.resolve(),
  };
}
