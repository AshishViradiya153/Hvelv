"use client";

import { useQuery } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { TreeFolder } from "@/features/content/server";
import type { ContentFilter } from "@/lib/constants";
import { fetcherSchema } from "@/lib/fetcher";
import { treeRootResponseSchema } from "@/lib/query/folderTreeSchema";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousTreeData } from "@/lib/query/placeholder";
import {
  apiOrgTreeRootUrl,
  apiPersonalTreeRootUrl,
} from "@/lib/utils/routes/apiRoutes";

import type { TreeRoot } from "./useTreeRoot";

/** Module-level: stable identity while pending. */
const EMPTY_FOLDERS: TreeFolder[] = [];

type OrgTreeRootOptions = OrgScope & {
  activeFilter: ContentFilter;
  space?: "library" | "personal" | undefined;
  tagIds?: string[] | undefined;
  enabled?: boolean | undefined;
};

export default function useOrgTreeRoot({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  activeFilter,
  space = "library",
  tagIds,
  enabled = true,
}: OrgTreeRootOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const key = orgDataKey(
    enabled && (organizationSlug || organizationId)
      ? space === "personal"
        ? apiPersonalTreeRootUrl(activeFilter, undefined, tagIds)
        : apiOrgTreeRootUrl(organizationSlug ?? "", activeFilter, tagIds)
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, isFetching, error, refetch } = useQuery({
    ...apiQueryOptions<TreeRoot>(key, "org-tree-root", (url, init) =>
      fetcherSchema(url, treeRootResponseSchema, init),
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
