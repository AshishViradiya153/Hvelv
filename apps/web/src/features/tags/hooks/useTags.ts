"use client";

import { tagsCatalogStore, type Tag } from "@/features/tags/client";
import { useOrgCatalog } from "@/lib/local-first";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

export type { Tag };

const EMPTY_TAGS: Tag[] = [];

type TagsOptions = OrgScope & {
  enabled?: boolean | undefined;
};

export default function useTags({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  enabled = true,
}: TagsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const { data, isPending, isFetching, error, refetch } = useOrgCatalog(
    tagsCatalogStore,
    { organizationSlug: organizationSlug ?? "", organizationId, enabled },
  );

  return {
    // No org identity yet: catalog is disabled and would read as loaded.
    hasOrgKey: Boolean(enabled && (organizationSlug || organizationId)),
    tags: data?.tags ?? EMPTY_TAGS,
    total: data?.total ?? 0,
    isPending,
    isFetching,
    error,
    refetch,
  };
}
