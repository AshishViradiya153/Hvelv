"use client";

import { useMemo } from "react";

import {
  isPendingWatermarkId,
  watermarksCatalogStore,
  type WatermarkPreset,
} from "@/features/viewer";
import { useOrgCatalog } from "@/lib/local-first";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

export type { WatermarkPreset } from "@/features/viewer";

const EMPTY_WATERMARKS: WatermarkPreset[] = [];

type WatermarkConfigsOptions = OrgScope & {
  enabled?: boolean | undefined;
};

export function useWatermarkConfigs({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  enabled = true,
}: WatermarkConfigsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const { data, isPending, isFetching, error, refetch } = useOrgCatalog(
    watermarksCatalogStore,
    { organizationSlug: organizationSlug ?? "", organizationId, enabled },
  );

  return {
    watermarkConfigs: data?.watermarkConfigs ?? EMPTY_WATERMARKS,
    total: data?.total ?? 0,
    isPending,
    isFetching,
    error,
    refetch,
  };
}

export function useWatermarkOptions(
  organizationSlug: string,
  organizationId?: string,
): WatermarkPreset[] {
  const { watermarkConfigs } = useWatermarkConfigs({
    organizationSlug,
    organizationId,
  });

  return useMemo(
    () =>
      watermarkConfigs.filter(
        (watermarkConfig) => !isPendingWatermarkId(watermarkConfig.id),
      ),
    [watermarkConfigs],
  );
}
