import "server-only";

import { and, db, eq, max } from "@hvelv/db";
import { dataRoomBoardSection } from "@hvelv/db/schema";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import {
  createBoardSectionSchema,
  deleteBoardSectionSchema,
  updateBoardSectionSchema,
} from "@/features/datarooms/schemas/board";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { ApiError } from "@/lib/api/errors";
import {
  auditTaskSectionCreated,
  auditTaskSectionDeleted,
  auditTaskSectionUpdated,
  memberTaskContext,
} from "@/lib/audit/dataroomBoardAudit";
import { advisoryXactLock } from "@/lib/db/advisoryLock";

import { parseParams, roomActor } from "./boardGuards";
import { mergeSectionTasksIntoGeneral } from "./ordering";
import {
  findBoardSectionInRoom,
  guardTaskMutation,
  type BoardSectionRecord,
} from "./shared";

export const createBoardSection = withActionAuthAndOrg<
  Record<string, unknown>,
  BoardSectionRecord
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<BoardSectionRecord>> => {
    const parsed = parseParams(createBoardSectionSchema, params);
    if (!parsed.ok) return parsed.result;

    const { dataRoomId, name, description } = parsed.data;

    const organizationId = context.organization.id;

    const guard = await guardTaskMutation(
      dataRoomId,
      organizationId,
      roomActor(context),
    );
    if (!guard.ok) return guard.result;

    const [section] = await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataRoomId, organizationId);
      await advisoryXactLock(tx, `board:${dataRoomId}:section-index`);

      const [maxOrder] = await tx
        .select({ maxOrderIndex: max(dataRoomBoardSection.orderIndex) })
        .from(dataRoomBoardSection)
        .where(eq(dataRoomBoardSection.dataRoomId, dataRoomId));

      return tx
        .insert(dataRoomBoardSection)
        .values({
          dataRoomId,
          name,
          description: description ?? null,
          orderIndex: (maxOrder?.maxOrderIndex ?? -1) + 1,
        })
        .returning({
          id: dataRoomBoardSection.id,
          name: dataRoomBoardSection.name,
          description: dataRoomBoardSection.description,
          orderIndex: dataRoomBoardSection.orderIndex,
        });
    });

    if (!section) {
      return { success: false, error: "Failed to create board section" };
    }

    auditTaskSectionCreated({
      ...memberTaskContext(context.user, organizationId, dataRoomId),
      section: { id: section.id, name: section.name },
    });

    return { success: true, data: section };
  },
  { minRole: "member" },
);
export const updateBoardSection = withActionAuthAndOrg<
  Record<string, unknown>,
  BoardSectionRecord
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<BoardSectionRecord>> => {
    const parsed = parseParams(updateBoardSectionSchema, params);
    if (!parsed.ok) return parsed.result;

    const { dataRoomId, sectionId, name, description } = parsed.data;

    const organizationId = context.organization.id;

    const guard = await guardTaskMutation(
      dataRoomId,
      organizationId,
      roomActor(context),
    );
    if (!guard.ok) return guard.result;

    const existing = await findBoardSectionInRoom(sectionId, dataRoomId);

    if (!existing) {
      return { success: false, error: "Section not found" };
    }

    const [section] = await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataRoomId, organizationId);
      return tx
        .update(dataRoomBoardSection)
        .set({
          ...(name !== undefined ? { name } : {}),
          ...(description !== undefined ? { description } : {}),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(dataRoomBoardSection.id, sectionId),
            eq(dataRoomBoardSection.dataRoomId, dataRoomId),
          ),
        )
        .returning({
          id: dataRoomBoardSection.id,
          name: dataRoomBoardSection.name,
          description: dataRoomBoardSection.description,
          orderIndex: dataRoomBoardSection.orderIndex,
        });
    });

    if (!section) {
      return { success: false, error: "Section not found" };
    }

    if (
      (name !== undefined && name !== existing.name) ||
      (description !== undefined &&
        description !== (existing.description ?? null))
    ) {
      auditTaskSectionUpdated({
        ...memberTaskContext(context.user, organizationId, dataRoomId),
        section: { id: section.id, name: section.name },
        previousName: existing.name,
      });
    }

    return { success: true, data: section };
  },
  { minRole: "member" },
);
export const deleteBoardSection = withActionAuthAndOrg<
  Record<string, unknown>,
  { id: string }
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<{ id: string }>> => {
    const parsed = parseParams(deleteBoardSectionSchema, params);
    if (!parsed.ok) return parsed.result;

    const { dataRoomId, sectionId } = parsed.data;

    const organizationId = context.organization.id;

    // Tasks fall back to General via ON DELETE SET NULL.
    const guard = await guardTaskMutation(
      dataRoomId,
      organizationId,
      roomActor(context),
    );
    if (!guard.ok) return guard.result;

    const existing = await findBoardSectionInRoom(sectionId, dataRoomId);

    if (!existing) {
      return { success: false, error: "Section not found" };
    }

    const linked = await db.query.dataRoomLinkBoardSection.findFirst({
      columns: { linkId: true },
      where: { sectionId },
    });
    if (linked) {
      return {
        success: false,
        error: "Section is connected to a dataroom link. Disconnect it first.",
      };
    }

    const movedTaskCount = await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataRoomId, organizationId);
      // Re-check under the room lock: a link connected after the pre-tx
      // check must block the delete (and the task merge it triggers).
      const linkedNow = await tx.query.dataRoomLinkBoardSection.findFirst({
        columns: { linkId: true },
        where: { sectionId },
      });
      if (linkedNow) {
        throw new ApiError({
          code: "bad_request",
          message:
            "Section is connected to a dataroom link. Disconnect it first.",
        });
      }
      const moved = await mergeSectionTasksIntoGeneral(
        tx,
        dataRoomId,
        sectionId,
      );
      await tx
        .delete(dataRoomBoardSection)
        .where(
          and(
            eq(dataRoomBoardSection.id, sectionId),
            eq(dataRoomBoardSection.dataRoomId, dataRoomId),
          ),
        );
      return moved;
    });

    auditTaskSectionDeleted({
      ...memberTaskContext(context.user, organizationId, dataRoomId),
      section: { id: sectionId, name: existing.name },
      movedTaskCount,
    });

    return { success: true, data: { id: sectionId } };
  },
  { minRole: "member" },
);
