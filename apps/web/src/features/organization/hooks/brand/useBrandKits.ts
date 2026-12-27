"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { BrandKit } from "@/features/content/server";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

const EMPTY_BRAND_KITS: BrandKit[] = [];

type BrandKitsOptions = OrgScope & {
  enabled?: boolean | undefined;
};

interface BrandKits {
  brandKits: BrandKit[];
  total: number;
}

const brandKitSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  isDefault: z.boolean(),
  logo: z.string().nullable(),
  banner: z.string().nullable(),
  dataroomContentLayout: z.string(),
  appearanceMode: z.string(),
  showBanner: z.boolean(),
  showFolderTree: z.boolean(),
  showLastUpdatedDate: z.boolean(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

const brandKitsSchema = z
  .looseObject({
    data: z.looseObject({
      brandKits: z.array(brandKitSchema),
      total: z.number(),
    }),
  })
  .transform((v) => v.data);

export default function useBrandKits({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  enabled = true,
}: BrandKitsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);

  const key = orgDataKey(
    queryEnabled ? "/api/v1/brand-kits" : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, isPending, error, refetch } = useQuery({
    ...apiQueryOptions<BrandKits>(
      key,
      "hooks/query/content/useBrandKits:key",
      (url, init) => fetcherSchema(url, brandKitsSchema, init),
    ),
  });

  return {
    brandKits: data?.brandKits ?? EMPTY_BRAND_KITS,
    total: data?.total ?? 0,
    isPending: Boolean(key) && isPending,
    isFetching,
    error,
    refetch,
  };
}
