import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

export interface LinkFieldResponse {
  viewId: string;
  viewerName: string | null;
  viewerEmail: string | null;
  viewedAt: Date;
  submittedAt: Date | null;
  responses: Array<{
    identifier: string;
    label: string;
    response: string;
  }>;
}

const linkFieldResponseSchema = z.object({
  viewId: z.string(),
  viewerName: z.string().nullable(),
  viewerEmail: z.string().nullable(),
  viewedAt: z.coerce.date(),
  submittedAt: z.coerce.date().nullable(),
  responses: z.array(
    z.object({
      identifier: z.string(),
      label: z.string(),
      response: z.string(),
    }),
  ),
});

const linkFieldResponseEnvelopeSchema = z
  .object({ data: linkFieldResponseSchema })
  .transform((v) => v.data);

type LinkFieldResponseOptions = OrgScope & {
  linkId: string;
  viewId: string;
  enabled?: boolean | undefined;
};

export function useLinkFieldResponse({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  linkId,
  viewId,
  enabled = true,
}: LinkFieldResponseOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const key = orgDataKey(
    enabled && Boolean(organizationSlug || organizationId) && linkId && viewId
      ? `/api/v1/links/${linkId}/custom-fields/responses/${viewId}`
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, error, isPending, refetch } = useQuery({
    ...apiQueryOptions<LinkFieldResponse>(
      key,
      "link-field-response",
      (url, init) => fetcherSchema(url, linkFieldResponseEnvelopeSchema, init),
    ),
  });

  return {
    response: data || null,
    isPending,
    error,
    refetch,
  };
}
