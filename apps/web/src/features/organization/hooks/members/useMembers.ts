"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import {
  orgMembersSchema,
  type OrgMembers,
} from "@/features/organization/shared/members";
import {
  toMemberWithDate,
  type Member,
} from "@/features/organization/shared/members/memberUtils.ts";
import { fetcherSchema } from "@/lib/fetcher";
import { membersDefaultUrl } from "@/lib/query/keys";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";

/** Stable identity while pending: a fresh mapped array per render busts downstream memos. */
const EMPTY_MEMBERS: Member[] = [];

const orgMembersResponseSchema = z
  .object({ data: orgMembersSchema })
  .transform((v) => v.data);

interface MembersOptions {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  enabled?: boolean | undefined;
}

export default function useMembers({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  enabled = true,
}: MembersOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);

  const key = orgDataKey(
    queryEnabled ? membersDefaultUrl() : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<OrgMembers>(
      key,
      "hooks/query/content/useMembers:key",
      (url, init) => fetcherSchema(url, orgMembersResponseSchema, init),
    ),
    placeholderData: keepPreviousData<OrgMembers>(key),
  });

  const members = useMemo<Member[]>(
    () => (data ? data.members.map(toMemberWithDate) : EMPTY_MEMBERS),
    [data],
  );

  return {
    members,
    total: data?.total ?? undefined,
    isPending: key && !data && !error,
    isFetching,
    error,
    refetch,
  };
}

export type { Member } from "@/features/organization/shared/members/memberUtils.ts";
