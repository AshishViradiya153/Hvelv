import "server-only";

import { getContentNodes } from "@/features/content/server/queries/shared/contentNodes";
import {
  createdAtFilters,
  parseAgreementFilter,
  parseLibraryFilter,
  parseListParams,
} from "@/features/content/shared/tables/params/tableParams.ts";
import type { RoomVisibilityActor } from "@/lib/api/roomExclusion";
import { toApiJson as asApiJson } from "@/lib/api/toApiJson";
import type { ContentFilter } from "@/lib/constants";
import { timezoneBoundResolver } from "@/lib/localization/apiTz";

type ListParams = ReturnType<typeof parseListParams>;
type ContentScope = Parameters<typeof getContentNodes>[0]["scope"];

/** Shared getContentNodes argument mapping for org + room SSR bootstraps
 * (scope stays per-surface; org passes filterDataRoomId/roomActor extras). */
export async function loadBootstrapContentPage(args: {
  listParams: ListParams;
  timeZone?: string | undefined;
  scope: ContentScope;
  activeFilter: ContentFilter;
  folderId: string | null;
  tagIds?: string[] | undefined;
  filterDataRoomId?: string | undefined;
  roomActor?: RoomVisibilityActor | undefined;
}) {
  const { listParams } = args;
  return getContentNodes({
    scope: args.scope,
    activeFilter: args.activeFilter,
    folderId: args.folderId,
    tagIds: args.tagIds,
    page: listParams.contentPage,
    perPage: listParams.contentPerPage,
    sort: listParams.contentSort,
    name: listParams.contentName,
    createdAt: createdAtFilters(
      listParams,
      timezoneBoundResolver(args.timeZone ?? "UTC"),
    ).content,
    ownerId: listParams.documentsUser,
    uploadedBy: listParams.documentsUploadedBy,
    fileTypes: listParams.documentsTypes,
    viewStatus: listParams.documentsViewStatus as
      "viewed" | "unviewed" | undefined,
    linkStatus: listParams.documentsLinkStatus as
      "linked" | "unlinked" | undefined,
    agreement: parseAgreementFilter(listParams.documentsAgreement),
    library: parseLibraryFilter(listParams.documentsLibrary),
    ...(args.filterDataRoomId !== undefined
      ? { filterDataRoomId: args.filterDataRoomId }
      : {}),
    ...(args.roomActor !== undefined ? { roomActor: args.roomActor } : {}),
  });
}

/** Assemble cache-seed fallback entries (null keys skipped), JSON-normalized. */
export function seedBootstrapFallback(
  entries: ReadonlyArray<readonly [string | null, unknown]>,
): Record<string, unknown> {
  const fallback: Record<string, unknown> = {};
  for (const [key, value] of entries) {
    if (key) fallback[key] = asApiJson(value);
  }
  return fallback;
}
