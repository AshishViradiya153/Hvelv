"use client";

import { useQuery } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { ContentFilter } from "@/lib/constants";
import { fetcherSchema } from "@/lib/fetcher";
import { folderTreeNodesResponseSchema } from "@/lib/query/folderTreeSchema";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";
import type { FolderTreeNode } from "@/lib/types/folderTree";
import { apiOrgNodesAllUrl } from "@/lib/utils/routes/apiRoutes";

export type { FolderTreeNode } from "@/lib/types/folderTree";

const EMPTY_FOLDERS: FolderTreeNode[] = [];

interface AllFoldersOptions {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  activeFilter: ContentFilter;
  excludeFolderIds?: string[] | undefined;
  enabled?: boolean | undefined;
}

export default function useAllFolders({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  activeFilter,
  excludeFolderIds = [],
  enabled = true,
}: AllFoldersOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled = enabled && Boolean(organizationSlug || organizationId);

  const key = orgDataKey(
    queryEnabled
      ? apiOrgNodesAllUrl(
          organizationSlug ?? "",
          activeFilter,
          excludeFolderIds,
        )
      : null,
    organizationSlug,
    organizationId,
  );

  const {
    data: folders,
    isFetching,
    error,
    refetch,
  } = useQuery({
    ...apiQueryOptions<FolderTreeNode[]>(
      key,
      "hooks/query/content/useAllFolders:key",
      (url, init) => fetcherSchema(url, folderTreeNodesResponseSchema, init),
    ),
    placeholderData: keepPreviousData(key),
  });

  return {
    folders: folders ?? EMPTY_FOLDERS,
    isPending: queryPending(key, folders, error),
    isFetching,
    error,
    refetch,
  };
}
