import "server-only";

import { z } from "zod";

import { db } from "@hvelv/db";
import { dataroomIdSchema, organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import {
  listRoomSections,
  type RoomSections,
} from "@/features/datarooms/server/requests/linkSections";
import { actionRoomActor } from "@/features/datarooms/server/rooms/orgAccess";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";

const listLinkSectionsSchema = z.object({
  organizationId: organizationIdSchema,
  dataRoomId: dataroomIdSchema,
});

export const listLinkSections = withActionAuthAndOrg<
  z.infer<typeof listLinkSectionsSchema>,
  RoomSections
>(
  async (
    context: OrgActionContext,
    params: z.infer<typeof listLinkSectionsSchema>,
  ): Promise<ActionOutcome<RoomSections>> => {
    const parsed = listLinkSectionsSchema.safeParse(params);
    if (!parsed.success) {
      return { success: false, error: "Invalid data room" };
    }

    const room = await db.query.dataRoom.findFirst({
      columns: { id: true },
      where: {
        id: parsed.data.dataRoomId,
        organizationId: context.organization.id,
      },
    });
    // Same answer as a missing room for a member excluded from it.
    if (
      !room ||
      !(await roomVisibleToActor(room.id, actionRoomActor(context)))
    ) {
      return { success: false, error: "Data room not found" };
    }

    const sections = await listRoomSections(room.id);
    return { success: true, data: sections };
  },
);
