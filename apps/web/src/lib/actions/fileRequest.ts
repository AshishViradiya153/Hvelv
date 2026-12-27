"use server";

import { z } from "zod";

import { db, eq } from "@hvelv/db";
import { dataroomIdSchema, organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import {
  actionRoomActor,
  dataroomOrgAccessError,
} from "@/features/datarooms/server/rooms/orgAccess";
import { filterVisibleRooms } from "@/lib/api/roomExclusion";
import { andAll } from "@/lib/db/sqlPredicates";

const roomIdSchema = z.object({
  organizationId: organizationIdSchema,
  dataRoomId: dataroomIdSchema,
});

export const listCollectFolders = withActionAuthAndOrg<
  z.infer<typeof roomIdSchema>,
  { id: string; name: string; parentId: string | null }[]
>(
  async (
    context: OrgActionContext,
    params: z.infer<typeof roomIdSchema>,
  ): Promise<
    ActionOutcome<{ id: string; name: string; parentId: string | null }[]>
  > => {
    const org = context.organization;

    const parsed = roomIdSchema.safeParse(params);
    if (!parsed.success) {
      return { success: false, error: "Invalid data room" };
    }

    const roomError = await dataroomOrgAccessError(
      parsed.data.dataRoomId,
      org.id,
      actionRoomActor(context),
    );
    if (roomError) {
      return { success: false, error: "Data room not found" };
    }
    const room = { id: parsed.data.dataRoomId };

    const folders = await db.query.node.findMany({
      columns: { id: true, name: true, parentId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.dataRoomId, room.id),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
      orderBy: { name: "asc" },
    });

    return { success: true, data: folders };
  },
);

const roomsSchema = z.object({
  organizationId: organizationIdSchema,
});

export const listOrgFoldersForCollect = withActionAuthAndOrg<
  z.infer<typeof roomsSchema>,
  { id: string; name: string; parentId: string | null }[]
>(
  async (
    context: OrgActionContext,
    params: z.infer<typeof roomsSchema>,
  ): Promise<
    ActionOutcome<{ id: string; name: string; parentId: string | null }[]>
  > => {
    const org = context.organization;

    const parsed = roomsSchema.safeParse(params);
    if (!parsed.success) {
      return { success: false, error: "Organization ID is required" };
    }

    const folders = await db.query.node.findMany({
      columns: { id: true, name: true, parentId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, org.id),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
            // every other library surface).
            ...[],
          ),
      },
      orderBy: { name: "asc" },
    });

    return { success: true, data: folders };
  },
);

export const listRoomsForCollect = withActionAuthAndOrg<
  z.infer<typeof roomsSchema>,
  { id: string; name: string }[]
>(
  async (
    context: OrgActionContext,
    params: z.infer<typeof roomsSchema>,
  ): Promise<ActionOutcome<{ id: string; name: string }[]>> => {
    const org = context.organization;

    const parsed = roomsSchema.safeParse(params);
    if (!parsed.success) {
      return { success: false, error: "Organization ID is required" };
    }

    const rows = await db.query.dataRoom.findMany({
      columns: { id: true, name: true },
      where: { organizationId: org.id, isArchived: false },
      orderBy: { name: "asc" },
    });
    // Rooms the member is excluded from are not offered as destinations.
    const visible = new Set(
      await filterVisibleRooms(
        actionRoomActor(context),
        rows.map((row) => row.id),
      ),
    );

    return { success: true, data: rows.filter((row) => visible.has(row.id)) };
  },
);
