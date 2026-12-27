"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import type { InvitationDistributionMode } from "@hvelv/db/enums";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { OrgInviteSettings } from "@/features/sharing/server/queries/invitations/getInviteSettings";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";

const DISTRIBUTION_MODES = [
  "SINGLE_LINK",
  "PER_RECIPIENT_LINK",
] as const satisfies readonly InvitationDistributionMode[];

const orgInviteSettingsSchema = z.object({
  defaultDistributionMode: z.enum(DISTRIBUTION_MODES),
});

const orgInviteSettingsResponseSchema = z
  .object({ data: orgInviteSettingsSchema })
  .transform((v) => v.data);

interface InviteSettingsOptions {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  enabled?: boolean | undefined;
}

export default function useInviteSettings({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  enabled = true,
}: InviteSettingsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const key = orgDataKey(
    enabled && (organizationSlug || organizationId)
      ? `/api/v1/link-invitation-settings`
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, error, refetch } = useQuery({
    ...apiQueryOptions<OrgInviteSettings>(key, "invite-settings", (url, init) =>
      fetcherSchema(url, orgInviteSettingsResponseSchema, init),
    ),
  });

  return {
    settings: data ?? null,
    isPending: queryPending(key, data, error),
    error,
    refetch,
  };
}

export type { OrgInviteSettings } from "@/features/sharing/server/queries/invitations/getInviteSettings";
