"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { viewerListRowPayloadSchema } from "@hvelv/shared/api/schemas/viewers";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { DateFilterIso } from "@/features/content";
import type { Viewer } from "@/features/content/server";
import { fetcherSchema } from "@/lib/fetcher";
import { viewersListUrl } from "@/lib/query/keys";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";

const EMPTY_VIEWERS: Viewer[] = [];

type ViewersOptions = OrgScope & {
  isArchived?: boolean | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  sort?: string | undefined;
  search?: string | undefined;
  tagIds?: string[] | undefined;
  dateFilter?: DateFilterIso | undefined;
  verifiedOnly?: boolean | undefined;
  downloadedOnly?: boolean | undefined;
  invited?: "yes" | "no" | undefined;
  internal?: "yes" | "no" | undefined;
  roomId?: string | undefined;
  enabled?: boolean | undefined;
};

const viewersResponseSchema = z
  .object({ data: viewerListRowPayloadSchema })
  .transform((v) => v.data);

type Viewers = z.infer<typeof viewersResponseSchema>;

export function useViewers({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  isArchived = false,
  page = 1,
  perPage = 10,
  sort,
  search,
  tagIds,
  dateFilter,
  verifiedOnly = false,
  downloadedOnly = false,
  invited,
  internal,
  roomId,
  enabled = true,
}: ViewersOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);

  const key = orgDataKey(
    queryEnabled
      ? viewersListUrl({
          page,
          perPage,
          isArchived,
          sort,
          search,
          tagIds,
          dateFilter,
          verifiedOnly,
          downloadedOnly,
          invited,
          internal,
          roomId,
        })
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, isPlaceholderData, error, refetch } = useQuery({
    ...apiQueryOptions<Viewers>(
      key,
      "hooks/query/content/useViewers:key",
      (url, init) => fetcherSchema(url, viewersResponseSchema, init),
    ),
    placeholderData: keepPreviousData<Viewers>(key),
  });

  return {
    viewers: data?.viewers ?? EMPTY_VIEWERS,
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
