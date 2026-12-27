"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { LinkPage } from "@/features/content/server";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

import { linkSchema } from "./useLinks";

const linkPageSchema = linkSchema.extend({
  enableNotification: z.boolean().nullable(),
  isArchived: z.boolean(),
  document: z
    .object({
      id: z.string(),
      name: z.string(),
      type: z.string().nullable(),
      contentType: z.string().nullable(),
      downloadOnly: z.boolean(),
    })
    .nullable(),
  dataroom: z.object({ id: z.string(), name: z.string() }).nullable(),
  allowList: z.array(z.string()),
  denyList: z.array(z.string()),
  allowListCount: z.number(),
  denyListCount: z.number(),
});

const linkPageResponseSchema = z
  .object({ data: linkPageSchema })
  .transform((v) => v.data);

type LinkPageOptions = OrgScope & {
  linkId: string;
  enabled?: boolean | undefined;
};

export function useLinkPage({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  linkId,
  enabled = true,
}: LinkPageOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled = enabled && Boolean(organizationSlug && linkId);
  const key = orgDataKey(
    queryEnabled ? `/api/v1/links/${linkId}/detail` : null,
    organizationSlug,
    organizationId,
  );

  const {
    data: link,
    isFetching,
    error,
    refetch,
  } = useQuery({
    ...apiQueryOptions<z.infer<typeof linkPageResponseSchema>>(
      key,
      "hooks/query/content/useLinkPage:key",
      (url, init) => fetcherSchema(url, linkPageResponseSchema, init),
    ),
    // Wire dates are ISO strings; revive for Date consumers.
    select: (wire): LinkPage => ({
      ...wire,
      expiresAt: wire.expiresAt ? new Date(wire.expiresAt) : null,
      createdAt: new Date(wire.createdAt),
      updatedAt: new Date(wire.updatedAt),
    }),
  });

  return {
    link,
    isPending: queryPending(key, link, error),
    isFetching,
    error,
    refetch,
  };
}
