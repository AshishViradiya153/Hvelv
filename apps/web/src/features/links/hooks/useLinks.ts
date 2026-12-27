"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { DateFilterIso, LinkFacetFilters } from "@/features/content";
import type { Links } from "@/features/content/server";
import { fetcherSchema } from "@/lib/fetcher";
import { linksListUrl } from "@/lib/query/keys";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";

export type { Links, Link } from "@/features/content/server";

const EMPTY_LINKS: Links["links"] = [];

export const linkSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  description: z.string().nullable(),
  key: z.string().nullable(),
  domainId: z.string().nullable(),
  domain: z.object({ slug: z.string() }).nullable(),
  linkType: z.string(),
  expiresAt: z.iso.datetime().nullable(),
  emailProtected: z.boolean(),
  emailAuthenticated: z.boolean(),
  allowDownload: z.boolean().nullable(),
  hasPassword: z.boolean(),
  enableScreenshotProtection: z.boolean().nullable(),
  enableScreenFencing: z.boolean().nullable(),
  enableWatermark: z.boolean().nullable(),
  enableAgreement: z.boolean().nullable(),
  enableEmbed: z.boolean(),
  isActive: z.boolean(),
  isArchived: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  documentId: z.string().nullable(),
  dataRoomId: z.string().nullable(),
  groupId: z.string().nullable(),
  audienceType: z.string(),
  group: z.object({ id: z.string(), name: z.string() }).nullable(),
  tags: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      color: z.string().nullable(),
    }),
  ),
  _count: z.object({ views: z.number(), invitationCampaigns: z.number() }),
});

export const linksSchema = z.object({
  links: z.array(linkSchema),
  total: z.number(),
  pageCount: z.number(),
  servedPage: z.number(),
  emptyReason: z.literal("no_visible_rooms").optional(),
});

export const linksResponseSchema = z
  .object({ data: linksSchema })
  .transform((v) => v.data);

export type WireLink = z.infer<typeof linkSchema>;
export type WireLinks = z.infer<typeof linksResponseSchema>;

/** Wire dates are ISO strings (fetched and seeded alike); revive for Date consumers. */
export function reviveLinkDate(link: WireLink): Links["links"][number] {
  return {
    ...link,
    expiresAt: link.expiresAt ? new Date(link.expiresAt) : null,
    createdAt: new Date(link.createdAt),
    updatedAt: new Date(link.updatedAt),
  };
}

export function reviveLinkDates(wire: WireLinks): Links {
  return {
    ...wire,
    links: wire.links.map(reviveLinkDate),
  };
}

type LinksOptions = OrgScope & {
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  groupId?: string | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  sort?: Array<{ id: string; desc: boolean }> | undefined;
  name?: string | undefined;
  tagIds?: string[] | undefined;
  isArchived?: boolean | undefined;
  dateFilter?: DateFilterIso | undefined;
  expiresDateFilter?: DateFilterIso | undefined;
  facetFilters?: LinkFacetFilters | undefined;
  enabled?: boolean | undefined;
};

export default function useLinks({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  documentId,
  dataRoomId,
  groupId,
  page = 1,
  perPage = 10,
  sort,
  name,
  tagIds,
  isArchived,
  dateFilter,
  expiresDateFilter,
  facetFilters,
  enabled = true,
}: LinksOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);
  const sortKey = sort ? JSON.stringify(sort) : undefined;
  const dateFromIso = dateFilter?.fromIso;
  const dateToIso = dateFilter?.toIso;
  const expiresFromIso = expiresDateFilter?.fromIso;
  const expiresToIso = expiresDateFilter?.toIso;

  const key = useMemo(() => {
    if (!queryEnabled) return null;
    return orgDataKey(
      linksListUrl({
        documentId,
        dataRoomId,
        groupId,
        page,
        perPage,
        sort: sortKey,
        name,
        tagIds,
        isArchived,
        dateFilter: { fromIso: dateFromIso, toIso: dateToIso },
        expiresDateFilter: { fromIso: expiresFromIso, toIso: expiresToIso },
        facetFilters,
      }),
      organizationSlug,
      organizationId,
    );
  }, [
    queryEnabled,
    organizationSlug,
    organizationId,
    documentId,
    dataRoomId,
    groupId,
    page,
    perPage,
    sortKey,
    name,
    tagIds,
    isArchived,
    dateFromIso,
    dateToIso,
    expiresFromIso,
    expiresToIso,
    facetFilters,
  ]);

  const { data, isFetching, isPending, isPlaceholderData, error, refetch } =
    useQuery({
      ...apiQueryOptions<WireLinks>(
        key,
        "hooks/query/content/useLinks:key",
        (url, init) => fetcherSchema(url, linksResponseSchema, init),
      ),
      select: reviveLinkDates,
      placeholderData: keepPreviousData(key),
    });

  const hasNoLinks = (data?.links.length ?? 0) === 0;

  return {
    links: data?.links ?? EMPTY_LINKS,
    total: data?.total ?? 0,
    pageCount: data?.pageCount ?? 1,
    servedPage: data?.servedPage,
    isPlaceholderData,
    emptyReason: data?.emptyReason,
    isFetching,
    isPending: isPending && hasNoLinks,
    error,
    refetch,
  };
}
