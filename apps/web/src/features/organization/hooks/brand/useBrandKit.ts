"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { BRAND_KIT_APPEARANCE_MODE_VALUES } from "@hvelv/db/enums";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { BrandKitDetails } from "@/features/content/server";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

export type { BrandKitDetails } from "@/features/content/server";

type BrandKitOptions = OrgScope & {
  brandKitId: string;
  enabled?: boolean | undefined;
};

const brandKitDetailsSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  isDefault: z.boolean(),
  logo: z.string().nullable(),
  logoClickUrl: z.string().nullable(),
  banner: z.string().nullable(),
  authTitle: z.string().nullable(),
  dataroomContentLayout: z.enum(["TABLE", "GALLERY"]),
  appearanceMode: z.enum(BRAND_KIT_APPEARANCE_MODE_VALUES),
  showBanner: z.boolean(),
  showFolderTree: z.boolean(),
  showLastUpdatedDate: z.boolean(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

const brandKitDetailsResponseSchema = z
  .looseObject({ data: brandKitDetailsSchema })
  .transform((v) => v.data);

export default function useBrandKit({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  brandKitId,
  enabled = true,
}: BrandKitOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled && Boolean(organizationSlug || organizationId) && brandKitId;

  const key = orgDataKey(
    queryEnabled ? `/api/v1/brand-kits/${brandKitId}` : null,
    organizationSlug,
    organizationId,
  );

  const {
    data: brandKit,
    isFetching,
    isPending,
    error,
    refetch,
  } = useQuery({
    ...apiQueryOptions<BrandKitDetails>(
      key,
      "hooks/query/content/useBrandKit:key",
      (url, init) => fetcherSchema(url, brandKitDetailsResponseSchema, init),
    ),
  });

  return {
    brandKit,
    isPending: Boolean(key) && isPending,
    isFetching,
    error,
    refetch,
  };
}
