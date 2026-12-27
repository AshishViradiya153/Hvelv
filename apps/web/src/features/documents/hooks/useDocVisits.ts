"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { setTimezoneParam } from "@/features/analytics";
import type {
  DocumentVisitSummaries,
  DocumentVisitSummary,
} from "@/features/analytics/server";
import {
  appendVisitParams,
  dateFilterUrlParams,
  type DateFilterIso,
} from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";

const documentVisitSummariesSchema = z.object({
  visits: z.array(
    z.object({
      viewId: z.string(),
      linkId: z.string().nullable(),
      documentId: z.string(),
      viewDurationTotal: z.number(),
      viewCompletionPercentage: z.number(),
      viewedAt: z.coerce.date(),
      viewerId: z.string().nullable(),
      viewerName: z.string().nullable(),
      viewerEmail: z.string().nullable(),
      isEmailVerified: z.boolean(),
      isInternal: z.boolean(),
      isAgreementAccepted: z.boolean(),
      documentPageCount: z.number().nullable(),
      documentType: z.string().nullable(),
      documentContentType: z.string().nullable(),
      documentLength: z.number().nullable(),
      versionNumber: z.number().nullable(),
      versionPageCount: z.number().nullable(),
      sheetNames: z.array(z.string()).nullable(),
      downloadedAt: z.coerce.date().nullable(),
      isDownloadOnly: z.boolean(),
      dataRoomId: z.string().nullable(),
      hasCustomFieldResponse: z.boolean(),
    }),
  ),
  total: z.number(),
  pageCount: z.number(),
  servedPage: z.number(),
  hasMore: z.boolean().optional(),
  cursor: z
    .object({ viewedAt: z.coerce.date(), viewId: z.string() })
    .optional(),
});

function docVisitsQueryParams(input: {
  page: number;
  perPage: number;
  verifiedOnly: boolean;
  viewer?: string | undefined;
  downloadedOnly: boolean;
  agreementOnly: boolean;
  internalOnly: boolean;
  dateFromIso?: string | undefined;
  dateToIso?: string | undefined;
  timeZone: string;
  dataroomId?: string | undefined;
}): URLSearchParams {
  const target = new URLSearchParams();
  appendVisitParams(target, {
    page: input.page,
    perPage: input.perPage,
    verifiedOnly: input.verifiedOnly,
    verifiedKey: QUERY_KEYS.documentVisits.verifiedOnly,
    viewer: input.viewer,
    downloadedOnly: input.downloadedOnly,
    agreementOnly: input.agreementOnly,
    internalOnly: input.internalOnly,
  });
  const dateParams = dateFilterUrlParams("documentVisits", {
    fromIso: input.dateFromIso,
    toIso: input.dateToIso,
  });
  for (const [key, value] of Object.entries(dateParams)) {
    if (value) target.set(key, value);
  }
  setTimezoneParam(target, input.timeZone);
  if (input.dataroomId) target.set("dataroomId", input.dataroomId);
  return target;
}

type DocVisitsOptions = OrgScope & {
  documentId: string;
  dataroomId?: string | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  dateFilter?: DateFilterIso | undefined;
  verifiedOnly?: boolean | undefined;
  viewer?: string | undefined;
  downloadedOnly?: boolean | undefined;
  agreementOnly?: boolean | undefined;
  internalOnly?: boolean | undefined;
  enabled?: boolean | undefined;
  refreshInterval?: number | undefined;
};

const EMPTY_VISITS: DocumentVisitSummary[] = [];

export default function useDocVisits({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  documentId,
  dataroomId,
  page = 1,
  perPage = 10,
  dateFilter,
  verifiedOnly = false,
  viewer,
  downloadedOnly = false,
  agreementOnly = false,
  internalOnly = false,
  enabled = true,
  refreshInterval,
}: DocVisitsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled && Boolean(organizationSlug || organizationId) && documentId;
  const timeZone = useResolvedTimezone();
  const dateFromIso = dateFilter?.fromIso;
  const dateToIso = dateFilter?.toIso;

  const key = useMemo(() => {
    if (!queryEnabled) return null;

    const params = docVisitsQueryParams({
      page,
      perPage,
      verifiedOnly,
      viewer,
      downloadedOnly,
      agreementOnly,
      internalOnly,
      dateFromIso,
      dateToIso,
      timeZone,
      dataroomId,
    });

    return orgDataKey(
      `/api/v1/documents/${documentId}/visits?${params.toString()}`,
      organizationSlug,
      organizationId,
    );
  }, [
    queryEnabled,
    organizationSlug,
    organizationId,
    documentId,
    dataroomId,
    page,
    perPage,
    dateFromIso,
    dateToIso,
    verifiedOnly,
    viewer,
    downloadedOnly,
    agreementOnly,
    internalOnly,
    timeZone,
  ]);

  const { data, isFetching, isPlaceholderData, error, refetch } = useQuery({
    ...apiQueryOptions<DocumentVisitSummaries>(
      key,
      "hooks/query/content/useDocVisits:key",
      (url: string, init?: RequestInit) =>
        fetcherSchema(url, documentVisitSummariesSchema, init),
    ),
    placeholderData: keepPreviousData<DocumentVisitSummaries>(key),
    ...(refreshInterval === undefined
      ? {}
      : {
          refetchInterval:
            queryEnabled && !dateFromIso && !dateToIso
              ? refreshInterval
              : false,
        }),
  });

  const visits: DocumentVisitSummary[] = data?.visits ?? EMPTY_VISITS;
  return {
    visits,
    total: data?.total ?? 0,
    pageCount: data?.pageCount ?? 0,
    servedPage: data?.servedPage,
    isPlaceholderData,
    hasMore: data?.hasMore,
    isPending: queryPending(key, data, error),
    isFetching,
    error,
    refetch,
  };
}
