import "server-only";

import type { NodeScopeRef } from "@/features/content/server/nodes/service/helpers/queries";
import { treeBadgeTagIds } from "@/features/content/server/queries/tags/treeTagContract";
import { folderDbStatusFromFilter, type ContentFilter } from "@/lib/constants";

import { getFolderTreeChildren, getFolderTreeRoot } from "./folderTree";

function orgTreeScope(params: {
  organizationId: string;
  ownerId?: string | undefined;
  ownOnlyUserId?: string | undefined;
}): NodeScopeRef {
  return params.ownerId
    ? {
        space: "PERSONAL",
        organizationId: params.organizationId,
        ownerId: params.ownerId,
      }
    : {
        space: "LIBRARY",
        organizationId: params.organizationId,
        ownerId: params.ownOnlyUserId,
      };
}

export async function getOrgTreeRoot(params: {
  organizationId: string;
  activeFilter: ContentFilter;
  ownerId?: string | undefined;
  ownOnlyUserId?: string | undefined;
  tagIds?: string[] | undefined;
  excludeFolderIds?: string[] | undefined;
}) {
  return getFolderTreeRoot({
    scope: orgTreeScope(params),
    folderStatus: folderDbStatusFromFilter(params.activeFilter),
    tagIds: treeBadgeTagIds(params.tagIds),
    excludeFolderIds: params.excludeFolderIds,
  });
}

export async function getOrgFolderChildren(params: {
  organizationId: string;
  activeFilter: ContentFilter;
  ownerId?: string | undefined;
  ownOnlyUserId?: string | undefined;
  parentId: string | null;
  tagIds?: string[] | undefined;
  excludeFolderIds?: string[] | undefined;
}) {
  return getFolderTreeChildren({
    scope: orgTreeScope(params),
    parentId: params.parentId,
    folderStatus: folderDbStatusFromFilter(params.activeFilter),
    tagIds: treeBadgeTagIds(params.tagIds),
    excludeFolderIds: params.excludeFolderIds,
  });
}
