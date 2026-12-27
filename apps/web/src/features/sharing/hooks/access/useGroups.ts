import { useQuery } from "@tanstack/react-query";

import {
  groupListRowsPayloadSchema,
  type GroupListRow,
} from "@hvelv/shared/api/schemas/groups";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { ListEnvelope } from "@/lib/api/listEnvelope";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";

const EMPTY_GROUPS: ViewerGroup[] = [];

type GroupsOptions = OrgScope & {
  dataRoomId?: string | undefined;
  tagIds?: string[] | undefined;
  isArchived?: boolean | undefined;
  enabled?: boolean | undefined;
};

export type ViewerGroup = GroupListRow;

export default function useGroups({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  dataRoomId,
  tagIds,
  isArchived = false,
  enabled = true,
}: GroupsOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const params = new URLSearchParams();
  if (dataRoomId) {
    params.append("dataRoomId", dataRoomId);
  }
  if (isArchived) {
    params.set("isArchived", "true");
  }
  const ids = (tagIds ?? []).flatMap((id) => {
    const t = typeof id === "string" ? id.trim() : "";
    return t ? [t] : [];
  });
  if (ids.length > 0) {
    params.set("tagId", ids.join(","));
  }

  const key = orgDataKey(
    enabled && (organizationSlug || organizationId)
      ? `/api/v1/groups?${params.toString()}`
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, error, refetch } = useQuery({
    ...apiQueryOptions<ListEnvelope<ViewerGroup>>(
      key,
      "hooks/query/useGroups:key",
      (url, init) => fetcherSchema(url, groupListRowsPayloadSchema, init),
    ),
    placeholderData: keepPreviousData<ListEnvelope<ViewerGroup>>(key),
  });

  return {
    groups: data?.data ?? EMPTY_GROUPS,
    isPending: queryPending(key, data, error),
    error,
    refetch,
  };
}
