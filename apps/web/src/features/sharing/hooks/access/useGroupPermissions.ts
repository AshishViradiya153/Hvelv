import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import {
  groupPermissionsPayloadSchema,
  type GroupPermissionsPayload,
} from "@hvelv/shared/api/schemas/groups";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

type GroupPermissionsOptions = OrgScope & {
  groupId: string;
  enabled?: boolean | undefined;
};

export type GroupPermissions = GroupPermissionsPayload;

const EMPTY_FOLDERS: GroupPermissions["folders"] = [];
const EMPTY_DOCUMENTS: GroupPermissions["documents"] = [];

export default function useGroupPermissions({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  groupId,
  enabled = true,
}: GroupPermissionsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const key = orgDataKey(
    enabled && Boolean(organizationSlug || organizationId) && groupId
      ? `/api/v1/groups/${groupId}/permissions`
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, isPending, error, refetch } = useQuery({
    ...apiQueryOptions<GroupPermissions>(
      key,
      "hooks/query/useGroupPermissions:key",
      (url, init) =>
        fetcherSchema(
          url,
          z
            .object({ data: groupPermissionsPayloadSchema })
            .transform((v) => v.data),
          init,
        ),
    ),
  });

  return {
    folders: data?.folders ?? EMPTY_FOLDERS,
    documents: data?.documents ?? EMPTY_DOCUMENTS,
    isPending: Boolean(key) && isPending,
    error,
    refetch,
  };
}
