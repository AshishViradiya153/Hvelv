"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { linkPresetDetailRowSchema } from "@hvelv/shared/api/schemas/link-presets";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { LinkPresetDetails } from "@/features/content/server";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

export type { LinkPresetDetails } from "@/features/content/server";

type LinkPresetOptions = OrgScope & {
  linkPresetId: string;
  enabled?: boolean | undefined;
};

const linkPresetDetailsResponseSchema = z
  .object({ data: linkPresetDetailRowSchema })
  .transform((v) => v.data);

export default function useLinkPreset({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  linkPresetId,
  enabled = true,
}: LinkPresetOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled && Boolean(organizationSlug || organizationId) && linkPresetId;

  const key = orgDataKey(
    queryEnabled ? `/api/v1/link-presets/${linkPresetId}` : null,
    organizationSlug,
    organizationId,
  );

  const {
    data: linkPreset,
    isFetching,
    isPending,
    error,
    refetch,
  } = useQuery({
    ...apiQueryOptions<LinkPresetDetails>(
      key,
      "hooks/query/content/useLinkPreset:key",
      (url, init) => fetcherSchema(url, linkPresetDetailsResponseSchema, init),
    ),
  });

  return {
    linkPreset,
    isPending: Boolean(key) && isPending,
    isFetching,
    error,
    refetch,
  };
}
