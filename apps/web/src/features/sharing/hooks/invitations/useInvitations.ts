import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import {
  INVITATION_STATUS_VALUES,
  type InvitationStatus,
  type MemberRole,
} from "@hvelv/db/enums";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { MEMBER_ROLES } from "@/features/organization";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";

/** Stable identity while pending: a fresh `[]` per render busts downstream memos. */
const EMPTY_INVITATIONS: Invitation[] = [];

interface InvitationsOptions {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  enabled?: boolean | undefined;
}

export interface Invitation {
  id: string;
  email: string;
  role: MemberRole;
  status: InvitationStatus;
  expiresAt: Date;
  createdAt: Date;
  inviter: {
    user: {
      name: string | null;
      email: string;
    };
  };
  organization?:
    | {
        id: string;
        name: string;
        slug: string;
      }
    | undefined;
}

const invitationWireSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: z.enum(MEMBER_ROLES).optional(),
  status: z.enum(INVITATION_STATUS_VALUES),
  expiresAt: z.string(),
  createdAt: z.string(),
  inviter: z
    .object({
      user: z
        .object({
          name: z.string().nullable().optional(),
          email: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
});

const invitationsResponseSchema = z.object({
  data: z.object({
    invitations: z.array(invitationWireSchema),
    total: z.number().optional(),
  }),
});

async function fetchInvitations(
  url: string,
  init?: RequestInit,
): Promise<{ invitations: Invitation[]; total: number }> {
  const payload = await fetcherSchema(url, invitationsResponseSchema, {
    method: "GET",
    credentials: "include",
    ...init,
  });
  const page = payload.data;
  const data = page.invitations;

  return {
    total: page.total ?? data.length,
    invitations: data.map((inv) => ({
      id: inv.id,
      email: inv.email,
      role: inv.role || "member",
      status: inv.status,
      expiresAt: new Date(inv.expiresAt),
      createdAt: new Date(inv.createdAt),
      inviter: {
        user: {
          name: inv.inviter?.user?.name ?? null,
          email: inv.inviter?.user?.email ?? "",
        },
      },
    })),
  };
}

export default function useInvitations({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  enabled = true,
}: InvitationsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);

  const key = orgDataKey(
    queryEnabled ? "/api/v1/invitations" : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<{ invitations: Invitation[]; total: number }>(
      key,
      "hooks/query/content/useInvitations:key",
      fetchInvitations,
    ),
    placeholderData: keepPreviousData(key),
  });

  return {
    invitations: data?.invitations ?? EMPTY_INVITATIONS,
    // True pending count (list page is capped); seat math must use this.
    pendingCount: data?.total ?? data?.invitations.length ?? 0,
    isPending: queryPending(key, data, error),
    isFetching,
    error,
    refetch,
  };
}
