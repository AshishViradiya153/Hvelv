"use client";

import { presetsCatalogStore, type LinkPreset } from "@/features/sharing";
import { useOrgCatalog } from "@/lib/local-first";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

const EMPTY_LINK_PRESETS: LinkPreset[] = [];

type LinkPresetsOptions = OrgScope & {
  enabled?: boolean | undefined;
};

export default function useLinkPresets({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  enabled = true,
}: LinkPresetsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const { data, isPending, isFetching, error, refetch } = useOrgCatalog(
    presetsCatalogStore,
    { organizationSlug: organizationSlug ?? "", organizationId, enabled },
  );

  return {
    linkPresets: data?.linkPresets ?? EMPTY_LINK_PRESETS,
    total: data?.total ?? 0,
    isPending,
    isFetching,
    error,
    refetch,
  };
}
