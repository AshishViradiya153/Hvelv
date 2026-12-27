import "server-only";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { getTreeRoot } from "@/features/content/server/queries/folders/trees/treeRoot";
import {
  hasInvalidContentFilterParams,
  parseListParams,
} from "@/features/content/shared/tables/params/tableParams.ts";
import { toContentListQuery } from "@/features/content/shared/tables/params/toContentListQuery.ts";
import type { ContentFilter } from "@/lib/constants";
import { folderDbStatusFromFilter } from "@/lib/constants/content";
import { buildContentParams } from "@/lib/query/contentListQuery";
import {
  apiRoomTreeRootUrl,
  getApiRoomContentUrl,
} from "@/lib/utils/routes/apiRoutes";

import {
  loadBootstrapContentPage,
  seedBootstrapFallback,
} from "./documentsBootstrap";

export type RoomDocumentsCacheSeeds = Record<string, unknown>;

/** Room documents page SSR seeds: tree root + unified nodes list. */
export async function loadRoomDocumentsBootstrap(args: {
  organizationSlug: string;
  organizationId: string;
  dataroomId: string;
  activeFilter: ContentFilter;
  folderId: string | null;
  tagIds?: string[] | undefined;
  ownOnlyUserId?: string | undefined;
  /** Viewer zone for strict date-bound parsing (seed must match the API). */
  timeZone?: string | undefined;
  searchParams?:
    | {
        [key: string]: string | string[] | undefined;
      }
    | undefined;
}): Promise<{ fallback: RoomDocumentsCacheSeeds } | null> {
  const listParams = parseListParams(args.searchParams ?? {});
  // Invalid filters: never seed (the client fetch 400s with the real error).
  if (hasInvalidContentFilterParams(listParams)) return null;
  const deletedView = args.activeFilter === "deleted";
  // Tree seed always carries tagIds so badge counts keep a stable structure.
  const rootTagIds = args.tagIds;

  const [treeRoot, contentPage] = await Promise.all([
    getTreeRoot({
      dataroomId: args.dataroomId,
      folderStatus: folderDbStatusFromFilter(args.activeFilter),
      tagIds: rootTagIds,
    }),
    loadBootstrapContentPage({
      listParams,
      timeZone: args.timeZone,
      scope: {
        kind: "dataroom",
        organizationId: args.organizationId,
        dataRoomId: args.dataroomId,
        ownOnlyUserId: args.ownOnlyUserId,
      },
      activeFilter: args.activeFilter,
      folderId: args.folderId,
      tagIds: args.tagIds,
    }),
  ]);

  const treeKey = orgDataKey(
    apiRoomTreeRootUrl(
      args.organizationSlug,
      args.dataroomId,
      deletedView,
      rootTagIds,
    ),
    args.organizationSlug,
    args.organizationId,
  );

  const contentKey = orgDataKey(
    getApiRoomContentUrl(
      args.organizationSlug,
      args.dataroomId,
      buildContentParams(
        toContentListQuery(listParams, {
          activeFilter: args.activeFilter,
          folderId: args.folderId,
          tagIds: args.tagIds,
        }),
      ),
    ),
    args.organizationSlug,
    args.organizationId,
  );

  return {
    fallback: seedBootstrapFallback([
      [treeKey, treeRoot],
      [contentKey, contentPage],
    ]),
  };
}
