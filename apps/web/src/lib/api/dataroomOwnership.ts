import { isAdmin } from "@/features/auth/shared/roles";
import {
  getRoom,
  type RoomRecord,
} from "@/features/content/server/queries/rooms/room";
import { assertRoomQueueable } from "@/features/datarooms/server/rooms/archiveGate";

import "server-only";

import { cache } from "react";

import {
  dataroomAllowed,
  type ApiActor,
} from "@/features/auth/server/api-key/actor";
import type { OrganizationContext } from "@/lib/api/context";
import { ApiError } from "@/lib/api/errors";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";

async function loadDataroomForAccess(
  context: Pick<OrganizationContext, "organizationId" | "userId" | "role">,
  dataRoomId: string,
): Promise<RoomRecord> {
  const userId = isAdmin(context.role) ? undefined : context.userId;
  const dataroom = await getRoom(dataRoomId, context.organizationId, userId);
  if (!dataroom) {
    throw new ApiError({ code: "not_found", message: "Dataroom not found" });
  }
  return dataroom;
}

export const resolveDataroomForAccess = cache(loadDataroomForAccess);

/** Bearer room load; uniform 404 on every miss. */
export async function resolveRoomForApiActor(
  actor: ApiActor,
  roomId: string,
  options?: {
    /** Queue doors: refuse an archived room exactly like the fetch door. */
    requireQueueable?: boolean | undefined;
  },
): Promise<RoomRecord> {
  const notFound = () =>
    new ApiError({ code: "not_found", message: "Not found" });
  if (!dataroomAllowed(actor, roomId)) {
    throw notFound();
  }
  if (actor.linkIds) {
    const { db } = await import("@hvelv/db");
    const link = await db.query.Link.findFirst({
      columns: { id: true },
      where: {
        id: { in: actor.linkIds },
        dataRoomId: roomId,
        organizationId: actor.organizationId,
      },
    });
    if (!link) {
      throw notFound();
    }
  }
  if (!(await roomVisibleToActor(roomId, actor))) {
    throw notFound();
  }
  const userId = isAdmin(actor.role) ? undefined : actor.userId;
  const dataroom = await getRoom(roomId, actor.organizationId, userId);
  if (!dataroom) {
    throw notFound();
  }
  // After the ownership 404: a hidden room must not confirm it exists.
  if (options?.requireQueueable) assertRoomQueueable(dataroom);
  return dataroom;
}
