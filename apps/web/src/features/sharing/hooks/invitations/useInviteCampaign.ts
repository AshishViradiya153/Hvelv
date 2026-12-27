"use client";

import { useQuery } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { campaignPath } from "@/features/sharing/shared/invitations/apiPaths.ts";
import {
  invitationCampaignForEditResponseSchema,
  type InvitationCampaignForEdit,
} from "@/features/sharing/shared/invitations/clientTypes";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";

interface InviteCampaignOptions {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  linkId: string;
  campaignId: string | null;
  enabled?: boolean | undefined;
}

export default function useInviteCampaign({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  linkId,
  campaignId,
  enabled = true,
}: InviteCampaignOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const key = orgDataKey(
    enabled && (organizationSlug || organizationId) && linkId && campaignId
      ? campaignPath(organizationSlug ?? "", linkId, campaignId)
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, error, refetch } = useQuery({
    ...apiQueryOptions<InvitationCampaignForEdit>(
      key,
      "invite-campaign",
      (url, init) =>
        fetcherSchema(url, invitationCampaignForEditResponseSchema, init),
    ),
  });

  return {
    campaign: data ?? null,
    isPending: queryPending(key, data, error),
    error,
    refetch,
  };
}
