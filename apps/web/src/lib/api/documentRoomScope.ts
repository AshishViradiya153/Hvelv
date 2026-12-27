import "server-only";

import { db } from "@hvelv/db";

import {
  assertDocAnalyticsRoomScope,
  type DocumentRoomScopeResult,
  type RoomScopeActor,
} from "@/features/analytics/server/versions/assertDocAnalyticsRoomScope";
import { assertDocumentActiveInRoom } from "@/features/datarooms/server/rooms/documentMembership";
import { ApiError } from "@/lib/api/errors";

export type DocumentRoomScopeRequest = {
  organizationId: string;
  documentId: string;
  searchParams: URLSearchParams;
  actor: RoomScopeActor;
};

/** Room + document-in-room auth for one request. */
async function assertDocumentRoomScope(
  request: DocumentRoomScopeRequest,
): Promise<DocumentRoomScopeResult> {
  const { dataroomId, groupId } = await assertDocAnalyticsRoomScope(
    request.organizationId,
    request.searchParams,
    request.actor,
  );
  if (dataroomId) {
    await assertDocumentActiveInRoom({
      documentId: request.documentId,
      dataRoomId: dataroomId,
    });
  }
  return { dataroomId, groupId };
}

export async function assertDocLinkScope(
  request: DocumentRoomScopeRequest,
): Promise<string | undefined> {
  const linkId = request.searchParams.get("linkId")?.trim();
  if (!linkId) return undefined;

  const dataroomId = request.searchParams.get("dataroomId")?.trim();
  const link = await db.query.Link.findFirst({
    where: { id: linkId, organizationId: request.organizationId },
    columns: { id: true, documentId: true, dataRoomId: true },
  });
  if (
    !link ||
    (link.documentId && link.documentId !== request.documentId) ||
    (link.dataRoomId && link.dataRoomId !== dataroomId)
  ) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  return linkId;
}

export async function assertScopedDocumentRoom(
  request: DocumentRoomScopeRequest,
): Promise<string | undefined> {
  const { dataroomId } = await assertDocumentRoomScope(request);
  return dataroomId;
}

/** Same gate plus the group filter the version-analytics handlers need. */
export async function assertAnalyticsScope(
  request: DocumentRoomScopeRequest,
): Promise<DocumentRoomScopeResult> {
  return assertDocumentRoomScope(request);
}
