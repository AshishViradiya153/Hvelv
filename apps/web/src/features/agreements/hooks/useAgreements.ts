"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { Agreements, DateFilterIso } from "@/features/content";
import { fetcherSchema } from "@/lib/fetcher";
import { agreementsListUrl } from "@/lib/query/keys";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";

export type { Agreement, Agreements } from "@/features/content";

/** Stable identity while pending: a fresh `[]` per render busts downstream memos. */
const EMPTY_AGREEMENTS: Agreements["agreements"] = [];

const agreementsSchema = z.object({
  agreements: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      createdAt: z.string(),
      updatedAt: z.string(),
      isArchived: z.boolean(),
      primaryProcessingStatus: z.string().nullable(),
      document: z
        .object({
          id: z.string(),
          name: z.string(),
          type: z.string().nullable(),
          contentType: z.string().nullable(),
        })
        .nullable(),
      _count: z.object({ links: z.number() }),
    }),
  ),
  total: z.number(),
  pageCount: z.number(),
  servedPage: z.number(),
});

const agreementsResponseSchema = z
  .object({ data: agreementsSchema })
  .transform((v) => v.data);

type AgreementsOptions = OrgScope & {
  page?: number | undefined;
  perPage?: number | undefined;
  name?: string | undefined;
  isArchived?: boolean | undefined;
  includeAgreementIds?: string[] | undefined;
  createdAt?: DateFilterIso | undefined;
  ownerId?: string | undefined;
  hasLinksOnly?: boolean | undefined;
  sort?: string | undefined;
  enabled?: boolean | undefined;
};

export default function useAgreements({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  page = 1,
  perPage = 10,
  name,
  isArchived = false,
  includeAgreementIds,
  createdAt,
  ownerId,
  hasLinksOnly = false,
  sort,
  enabled = true,
}: AgreementsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);

  const key = useMemo(() => {
    if (!queryEnabled) return null;
    return orgDataKey(
      agreementsListUrl({
        page,
        perPage,
        name,
        isArchived,
        includeAgreementIds,
        createdAt,
        ownerId,
        hasLinksOnly,
        sort,
      }),
      organizationSlug,
      organizationId,
    );
  }, [
    queryEnabled,
    organizationSlug,
    organizationId,
    page,
    perPage,
    name,
    isArchived,
    createdAt,
    ownerId,
    hasLinksOnly,
    sort,
    includeAgreementIds,
  ]);

  const { data, isFetching, isPlaceholderData, error, refetch } = useQuery({
    ...apiQueryOptions<Agreements>(
      key,
      "hooks/query/content/useAgreements:key",
      (url, init) => fetcherSchema(url, agreementsResponseSchema, init),
    ),
    placeholderData: keepPreviousData<Agreements>(key),
  });

  return {
    agreements: data?.agreements ?? EMPTY_AGREEMENTS,
    total: data?.total ?? 0,
    pageCount: data?.pageCount ?? 1,
    servedPage: data?.servedPage,
    isPlaceholderData,
    isPending: queryPending(key, data, error),
    isFetching,
    error,
    refetch,
  };
}
