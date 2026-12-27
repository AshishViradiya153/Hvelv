import { isAdmin } from "@/features/auth";

import "server-only";

import type { ApiActor } from "@/features/auth/server";
import {
  getDocument,
  listRoomOptions,
  type RoomOption,
} from "@/features/content/server";
import { findDocument } from "@/features/documents/server";
import { ApiError } from "@/lib/api/errors";

export type VisitRoom = RoomOption;

/** Rooms containing this document that the actor is allowed to use as a visits filter. */
export async function listDocumentVisitRooms(
  actor: ApiActor,
  documentId: string,
): Promise<VisitRoom[]> {
  const [accessible, detail] = await Promise.all([
    findDocument(actor, documentId),
    getDocument({
      documentId,
      organizationId: actor.organizationId,
      userId: actor.userId,
      roomActor: {
        userId: actor.userId,
        scope: actor.scope,
      },
    }),
  ]);
  if (!accessible || !detail) {
    throw new ApiError({ code: "not_found", message: "Document not found" });
  }
  if (actor.linkIds) return [];

  const ids = [...new Set(detail.datarooms.map((room) => room.id))];
  if (ids.length === 0) return [];

  const rooms = await listRoomOptions({
    organizationId: actor.organizationId,
    // Admins bypass room exclusion everywhere else; keep the options in sync
    // with the visits endpoint's room-scope check.
    userId: isAdmin(actor.role) ? undefined : actor.userId,
    ids,
  });

  return actor.dataroomIds
    ? rooms.filter((room) => actor.dataroomIds?.includes(room.id))
    : rooms;
}
