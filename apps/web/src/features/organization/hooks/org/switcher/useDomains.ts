"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";

export interface Domain {
  id: string;
  slug: string;
  verified: boolean;
  expiredUrl: string | null;
  notFoundUrl: string | null;
  primary: boolean;
  archived: boolean;
  lastChecked: string | null;
  organizationId: string;
  createdAt: string;
  updatedAt: string;
  txtToken?: string | undefined;
  _count?:
    | {
        links: number;
      }
    | undefined;
}

const EMPTY_DOMAINS: Domain[] = [];

interface DomainsOptions {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  archived?: boolean | undefined;
  search?: string | undefined;
  sort?: string | undefined;
  verified?: string | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
  enabled?: boolean | undefined;
  select?: "minimal" | "full" | undefined;
}

interface Domains {
  data: {
    domains: Domain[];
    pagination: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
  };
}

const domainSchema = z.looseObject({
  id: z.string(),
  slug: z.string(),
  verified: z.boolean(),
  expiredUrl: z.string().nullable(),
  notFoundUrl: z.string().nullable(),
  primary: z.boolean(),
  archived: z.boolean(),
  lastChecked: z.string().nullable(),
  organizationId: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  txtToken: z.string().optional(),
  _count: z.looseObject({ links: z.number() }).optional(),
});

const domainsSchema = z.looseObject({
  data: z.looseObject({
    domains: z.array(domainSchema),
    pagination: z.looseObject({
      page: z.number(),
      pageSize: z.number(),
      total: z.number(),
      totalPages: z.number(),
    }),
  }),
});

export default function useDomains({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  archived,
  search,
  sort,
  verified,
  page,
  pageSize,
  enabled = true,
  select,
}: DomainsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);

  const searchParams = new URLSearchParams();
  if (archived !== undefined) {
    searchParams.set("archived", String(archived));
  }
  if (search) {
    searchParams.set("search", search);
  }
  if (sort) {
    searchParams.set("sort", sort);
  }
  if (verified) {
    searchParams.set("verified", verified);
  }
  if (page !== undefined) {
    searchParams.set("page", String(page));
  }
  if (pageSize !== undefined) {
    searchParams.set("pageSize", String(pageSize));
  }
  if (select) {
    searchParams.set("select", select);
  }

  const queryString = searchParams.toString();
  const key = orgDataKey(
    queryEnabled
      ? `/api/v1/domains${queryString ? `?${queryString}` : ""}`
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<Domains>(
      key,
      "hooks/query/content/useDomains:key",
      (url, init) => fetcherSchema(url, domainsSchema, init),
    ),
    placeholderData: keepPreviousData(key),
  });

  return {
    domains: data?.data.domains ?? EMPTY_DOMAINS,
    pagination: data?.data.pagination,
    isPending: queryPending(key, data, error),
    isFetching,
    error,
    refetch,
  };
}
