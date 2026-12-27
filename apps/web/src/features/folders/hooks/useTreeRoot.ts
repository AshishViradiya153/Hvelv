"use client";

import { useQuery } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { TreeFolder, TreeRoot } from "@/features/content/server";
import { fetcherSchema } from "@/lib/fetcher";
import { treeRootSchema } from "@/lib/query/folderTreeSchema";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousTreeData } from "@/lib/query/placeholder";
import { apiRoomTreeRootUrl } from "@/lib/utils/routes/apiRoutes";

export type { TreeFolder, TreeRoot } from "@/features/content/server";

/** Module-level: stable identity while pending. */
const EMPTY_FOLDERS: TreeFolder[] = [];

type TreeRootOptions = OrgScope & {
  dataroomId: string;
  deletedView?: boolean | undefined;
  tagIds?: string[] | undefined;
  enabled?: boolean | undefined;
};

export default function useTreeRoot({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  dataroomId,
  deletedView = false,
  tagIds,
  enabled = true,
}: TreeRootOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const key = orgDataKey(
    enabled && (organizationSlug || organizationId) && dataroomId
      ? apiRoomTreeRootUrl(
          organizationSlug ?? "",
          dataroomId,
          deletedView,
          tagIds,
        )
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<TreeRoot>(
      key,
      "hooks/query/content/useTreeRoot:useTreeRoot",
      (url, init) => fetcherSchema(url, treeRootSchema, init),
    ),
    placeholderData: keepPreviousTreeData<TreeRoot>(key),
  });

  return {
    folders: data?.folders ?? EMPTY_FOLDERS,
    isPending: queryPending(key, data, error),
    isFetching,
    error,
    refetch,
  };
}
