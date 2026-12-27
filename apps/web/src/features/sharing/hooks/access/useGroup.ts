import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import {
  groupDetailSchema,
  type GroupDetail,
} from "@hvelv/shared/api/schemas/groups";
import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";

type GroupOptions = OrgScope & {
  groupId: string;
  enabled?: boolean | undefined;
};

export default function useGroup({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  groupId,
  enabled = true,
}: GroupOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const key = orgDataKey(
    enabled && Boolean(organizationSlug || organizationId) && groupId
      ? `/api/v1/groups/${groupId}/detail`
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, error, isPending, refetch } = useQuery({
    ...apiQueryOptions<GroupDetail>(
      key,
      "hooks/query/useGroup:key",
      (url, init) =>
        fetcherSchema(
          url,
          z.object({ data: groupDetailSchema }).transform((v) => v.data),
          init,
        ),
    ),
  });

  return {
    group: data,
    isPending: Boolean(key) && isPending,
    error,
    refetch,
  };
}
