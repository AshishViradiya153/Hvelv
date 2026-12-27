"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { AgreementAcceptances } from "@/features/agreements/shared/acceptances";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";

const EMPTY_ACCEPTANCES: AgreementAcceptances["acceptances"] = [];

const agreementAcceptancesSchema = z.object({
  acceptances: z.array(
    z.object({
      id: z.string(),
      viewerName: z.string().nullable(),
      viewerEmail: z.string().nullable(),
      acceptedAt: z.string(),
      linkId: z.string().nullable(),
      linkName: z.string().nullable(),
      viewId: z.string(),
      dataRoomId: z.string().nullable(),
      dataRoomName: z.string().nullable(),
      agreementDocumentId: z.string(),
      agreementDocumentName: z.string().nullable(),
      documentVersionId: z.string(),
      versionNumber: z.number(),
    }),
  ),
  total: z.number(),
  pageCount: z.number(),
  servedPage: z.number(),
  nextCursor: z.string().nullable().optional(),
});

const agreementAcceptancesResponseSchema = z
  .object({ data: agreementAcceptancesSchema })
  .transform((v) => v.data);

export type AgreementAcceptancesOptions = OrgScope & {
  documentId: string;
  page?: number | undefined;
  perPage?: number | undefined;
  enabled?: boolean | undefined;
};

export function useAgreementAcceptances({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  documentId,
  page = 1,
  perPage = 10,
  enabled = true,
}: AgreementAcceptancesOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });

  const queryEnabled =
    enabled &&
    Boolean(documentId) &&
    Boolean(organizationSlug || organizationId);

  const key = useMemo(() => {
    if (!queryEnabled) return null;

    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("perPage", String(perPage));

    return orgDataKey(
      `/api/v1/documents/${encodeURIComponent(documentId)}/acceptances?${params.toString()}`,
      organizationSlug,
      organizationId,
    );
  }, [
    queryEnabled,
    documentId,
    organizationSlug,
    organizationId,
    page,
    perPage,
  ]);

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<AgreementAcceptances>(
      key,
      "hooks/query/useAgreementAcceptances:key",
      (url, init) =>
        fetcherSchema(url, agreementAcceptancesResponseSchema, init),
    ),
    placeholderData: keepPreviousData<AgreementAcceptances>(key),
  });

  return {
    acceptances: data?.acceptances ?? EMPTY_ACCEPTANCES,
    total: data?.total ?? 0,
    pageCount: data?.pageCount ?? 1,
    // Offset mode (the dashboard table) is bounded at 10k rows server-side.
    // Cursor mode is the escape hatch; its next page handle is surfaced here
    // so a consumer can continue with `cursor` when it is present.
    nextCursor: data?.nextCursor ?? null,
    isPending: queryPending(key, data, error),
    isFetching,
    error,
    refetch,
  };
}
