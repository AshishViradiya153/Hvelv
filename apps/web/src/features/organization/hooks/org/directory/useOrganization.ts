"use client";

import { useQuery } from "@tanstack/react-query";

import { orgQueryKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import {
  organizationWithAccessSchema,
  type OrganizationWithAccess,
} from "@/lib/types/organization";

interface OrganizationOptions {
  organizationSlug: string;
  enabled?: boolean | undefined;
  invite?: boolean | undefined;
}

export default function useOrganization({
  organizationSlug,
  enabled = true,
  invite = false,
}: OrganizationOptions) {
  const queryEnabled = enabled && organizationSlug;

  const key = queryEnabled ? orgQueryKey(organizationSlug, invite) : null;

  const {
    data: organization,
    isFetching,
    error,
    refetch,
  } = useQuery({
    ...apiQueryOptions<OrganizationWithAccess>(
      key,
      "organization:detail",
      (url, init) => fetcherSchema(url, organizationWithAccessSchema, init),
    ),
  });

  return {
    organization,
    isPending: Boolean(key && !organization && !error),
    isFetching,
    error,
    refetch,
  };
}
