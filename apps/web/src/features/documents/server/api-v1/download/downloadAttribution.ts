import "server-only";

import { contentScopeForRole } from "@/features/auth";
import type { ApiKeyContext } from "@/features/auth/server";
import { dataroomIdsForDocument } from "@/features/documents/server/placement/roomPlacements";
import { filterVisibleRooms } from "@/lib/api/roomExclusion";

import { pickDownloadDataroom } from "./downloadRoom";

/** Room attribution for a v1 document download. */
export async function downloadDataroomId(params: {
  request: Request;
  context: ApiKeyContext;
  documentId: string;
}): Promise<string | undefined> {
  const requested =
    new URL(params.request.url).searchParams.get("dataroomId")?.trim() ||
    undefined;
  const placementRoomIds = await dataroomIdsForDocument(
    params.documentId,
    params.context.organizationId,
    { status: "active" },
  );
  const visibleRoomIds = await filterVisibleRooms(
    {
      userId: params.context.userId,
      scope: contentScopeForRole(params.context.role),
    },
    placementRoomIds,
  );
  const keyRoomIds = params.context.dataroomIds
    ? new Set<string>(params.context.dataroomIds)
    : null;
  const scopedRoomIds = keyRoomIds
    ? visibleRoomIds.filter((id) => keyRoomIds.has(id))
    : visibleRoomIds;
  return pickDownloadDataroom(requested, scopedRoomIds);
}
