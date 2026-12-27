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
  actionRoomActor,
  dataroomOrgAccessError,
} from "@/features/datarooms/server/rooms/orgAccess";

export interface QaAttachOption {
  nodeId: string;
  documentId: string | null;
  label: string;
}

/** Flat active room items for the staff Add-Q&A context picker. */
export const getRoomQaAttachOptions = withActionAuthAndOrg<
  { dataRoomId: string; organizationId: string },
  { options: QaAttachOption[] }
>(
  async (
    context: OrgActionContext,
    params: { dataRoomId: string; organizationId: string },
  ): Promise<ActionOutcome<{ options: QaAttachOption[] }>> => {
    const parsed = z
      .object({
        dataRoomId: dataroomIdSchema,
        organizationId: organizationIdSchema,
      })
      .safeParse(params);
    if (!parsed.success) {
      return { success: false, error: "Invalid data room" };
    }
    const organizationId = context.organization.id;
    const room = await db.query.dataRoom.findFirst({
      columns: { id: true },
      where: { id: parsed.data.dataRoomId, organizationId },
    });
    if (!room) {
      return { success: false, error: "Data room not found" };
    }
    // with every sibling Q&A action's qaRoomAccessError read scope.
    const accessError = await dataroomOrgAccessError(
      parsed.data.dataRoomId,
      organizationId,
      actionRoomActor(context),
    );
    if (accessError) {
      return { success: false, error: accessError };
    }
    const rows = await db.query.node.findMany({
      columns: { id: true, documentId: true, name: true, nodeType: true },
      where: {
        dataRoomId: parsed.data.dataRoomId,
        organizationId,
        status: "active",
      },
      orderBy: (t, { asc }) => [asc(t.name)],
      limit: 1000,
    });
    return {
      success: true,
      data: {
        options: rows.map((row) => ({
          nodeId: row.id,
          documentId:
            row.nodeType === "DOCUMENT" ? (row.documentId ?? null) : null,
          label: row.nodeType === "FOLDER" ? `${row.name} (folder)` : row.name,
        })),
      },
    };
  },
  { minRole: "member" },
);
