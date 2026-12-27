"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { fetcherSchema } from "@/lib/fetcher";
import { folderTreeNodeSchema } from "@/lib/query/folderTreeSchema";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";
import { apiRoomNodesAllUrl } from "@/lib/utils/routes/apiRoutes";

import type { FolderTreeNode } from "./useAllFolders";

/** Module-level: stable identity while pending. */
const EMPTY_FOLDERS: FolderTreeNode[] = [];

interface AllDataroomFoldersOptions {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  dataroomId: string | null;
  excludeFolderIds?: string[] | undefined;
  enabled?: boolean | undefined;
}

export default function useAllRoomFolders({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  dataroomId,
  excludeFolderIds = [],
  enabled = true,
}: AllDataroomFoldersOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const queryEnabled =
    enabled &&
    Boolean(organizationSlug || organizationId) &&
    Boolean(dataroomId);

  const key = orgDataKey(
    queryEnabled && dataroomId
      ? apiRoomNodesAllUrl(organizationSlug ?? "", dataroomId, excludeFolderIds)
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
      "hooks/query/content/useAllRoomFolders:key",
      (url, init) => fetcherSchema(url, z.array(folderTreeNodeSchema), init),
    ),
    placeholderData: keepPreviousData<FolderTreeNode[]>(key),
  });

  return {
    folders: folders ?? EMPTY_FOLDERS,
    isPending: queryPending(key, folders, error),
    isFetching,
    error,
    refetch,
  };
}
