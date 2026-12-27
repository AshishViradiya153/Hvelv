import "server-only";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import { getOrgTreeRoot } from "@/features/content/server/queries/folders/trees/orgTree";
import {
  hasInvalidContentFilterParams,
  parseListParams,
} from "@/features/content/shared/tables/params/tableParams.ts";
import { toContentListQuery } from "@/features/content/shared/tables/params/toContentListQuery.ts";
import type { RoomVisibilityActor } from "@/lib/api/roomExclusion";
import type { ContentFilter } from "@/lib/constants";
import {
  buildContentParams,
  toContentQueryString,
} from "@/lib/query/contentListQuery";
import {
  apiOrgTreeRootUrl,
  apiPersonalContentUrl,
  apiPersonalTreeRootUrl,
} from "@/lib/utils/routes/apiRoutes";

import {
  loadBootstrapContentPage,
  seedBootstrapFallback,
} from "./documentsBootstrap";

export type OrgDocumentsCacheSeeds = Record<string, unknown>;

export type OrgDocumentsBootstrap = {
  fallback: OrgDocumentsCacheSeeds;
};

/** SSR seed for org ContentTable: tree root + unified nodes list. */
export async function loadOrgDocumentsBootstrap(args: {
  organizationId: string;
  organizationSlug: string;
  activeFilter: ContentFilter;
  space?: "library" | "personal" | undefined;
  ownerId?: string | undefined;
  ownOnlyUserId?: string | undefined;
  /** Actor for room-chip/filter visibility (matches the API). */
  roomActor?: RoomVisibilityActor | undefined;
  folderId: string | null;
  tagIds?: string[] | undefined;
  /** Viewer zone for strict date-bound parsing (seed must match the API). */
  timeZone?: string | undefined;
  searchParams?:
    | {
        [key: string]: string | string[] | undefined;
      }
    | undefined;
}): Promise<OrgDocumentsBootstrap | null> {
  const listParams = parseListParams(args.searchParams ?? {});
  // Invalid filters: never seed (the client fetch 400s with the real error).
  if (hasInvalidContentFilterParams(listParams)) return null;
  const rootTagIds = args.tagIds;
  const isPersonal = args.space === "personal";

  const listQuery = toContentListQuery(listParams, {
    activeFilter: args.activeFilter,
    folderId: args.folderId,
    tagIds: args.tagIds,
  });
  const [treeRoot, contentPage] = await Promise.all([
    getOrgTreeRoot({
      organizationId: args.organizationId,
      ownerId: isPersonal ? args.ownerId : undefined,
      ownOnlyUserId: isPersonal ? undefined : args.ownOnlyUserId,
      activeFilter: args.activeFilter,
      tagIds: rootTagIds,
    }),
    loadBootstrapContentPage({
      listParams,
      timeZone: args.timeZone,
      scope: isPersonal
        ? {
            kind: "personal",
            organizationId: args.organizationId,
            ownerId: args.ownerId ?? "",
          }
        : {
            kind: "library",
            organizationId: args.organizationId,
            ownOnlyUserId: args.ownOnlyUserId,
          },
      activeFilter: args.activeFilter,
      folderId: args.folderId,
      tagIds: args.tagIds,
      filterDataRoomId: listParams.documentsDataRoom,
      roomActor: args.roomActor,
    }),
  ]);

  const treeKey = orgDataKey(
    isPersonal
      ? apiPersonalTreeRootUrl(args.activeFilter, undefined, rootTagIds)
      : apiOrgTreeRootUrl(args.organizationSlug, args.activeFilter, rootTagIds),
    args.organizationSlug,
    args.organizationId,
  );

  const contentFields = buildContentParams(listQuery);
  const contentKey = orgDataKey(
    isPersonal
      ? apiPersonalContentUrl(contentFields)
      : `/api/v1/content?${toContentQueryString(listQuery)}`,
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
