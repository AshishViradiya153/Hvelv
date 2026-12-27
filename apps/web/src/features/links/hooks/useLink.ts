"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

/** The `/api/v1/links/:id/detail` payload (camelCase, allow/deny lists included). */
export interface LinkDetails {
  id: string;
  name: string | null;
  linkType: string;
  emailProtected: boolean;
  emailAuthenticated: boolean;
  allowDownload: boolean | null;
  enableWatermark: boolean | null;
  enableAgreement: boolean | null;
  enableNotification: boolean | null;
  expiresAt: string | null;
  allowList: string[];
  denyList: string[];
  groupId: string | null;
  audienceType: string;
  documentId: string | null;
  dataRoomId: string | null;
}

const linkDetailsSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  linkType: z.string(),
  emailProtected: z.boolean(),
  emailAuthenticated: z.boolean(),
  allowDownload: z.boolean().nullable(),
  enableWatermark: z.boolean().nullable(),
  enableAgreement: z.boolean().nullable(),
  enableNotification: z.boolean().nullable(),
  expiresAt: z.string().nullable(),
  allowList: z.array(z.string()),
  denyList: z.array(z.string()),
  groupId: z.string().nullable(),
  audienceType: z.string(),
  documentId: z.string().nullable(),
  dataRoomId: z.string().nullable(),
});

const linkDetailsResponseSchema = z
  .object({ data: linkDetailsSchema })
  .transform((v) => v.data);

type LinkOptions = OrgScope & {
  linkId: string;
  enabled?: boolean | undefined;
};

export default function useLink({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  linkId,
  enabled = true,
}: LinkOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled && Boolean(organizationSlug || organizationId) && linkId;

  const key = orgDataKey(
    queryEnabled ? `/api/v1/links/${encodeURIComponent(linkId)}/detail` : null,
    organizationSlug,
    organizationId,
  );

  const {
    data: link,
    isFetching,
    isPending,
    error,
    refetch,
  } = useQuery({
    ...apiQueryOptions<LinkDetails>(
      key,
      "hooks/query/content/useLink:key",
      (url, init) => fetcherSchema(url, linkDetailsResponseSchema, init),
    ),
  });

  return {
    link,
    isPending: Boolean(key) && isPending,
    isFetching,
    error,
    refetch,
  };
}
