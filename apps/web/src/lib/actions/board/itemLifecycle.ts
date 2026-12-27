import "server-only";

import { and, count, db, eq } from "@hvelv/db";
import {
  dataRoomBoardItem,
  dataRoomBoardItemAction,
  dataRoomBoardItemAssignee,
} from "@hvelv/db/schema";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import {
  archiveBoardItemSchema,
  deleteBoardItemSchema,
  duplicateBoardItemSchema,
  rebalanceBoardItemSchema,
  restoreBoardItemSchema,
} from "@/features/datarooms/schemas/board";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { type AuditUser } from "@/lib/audit/auditActor";
import {
  auditTaskArchived,
  auditTaskDuplicated,
  auditTaskRestored,
  memberTaskContext,
} from "@/lib/audit/dataroomBoardAudit";

import {
  ARCHIVED_TASK_ERROR,
  itemInRoomWhere,
  parseParams,
  roomActor,
  type RoomActor,
} from "./boardGuards";
import {
  appendBoardKey,
  BoardOrderError,
  insertBoardKey,
  type BoardOrderScope,
} from "./ordering";
import {
  appendScope,
  executeDeleteBoardItem,
  guardTaskMutation,
} from "./shared";

export const deleteBoardItem = withActionAuthAndOrg<
  Record<string, unknown>,
  void
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<void>> => {
    const parsed = parseParams(deleteBoardItemSchema, params);
    if (!parsed.ok) return parsed.result;

    const { itemId, dataRoomId } = parsed.data;

    const organizationId = context.organization.id;

    return executeDeleteBoardItem({
      itemId,
      dataRoomId,
      organizationId,
      actor: roomActor(context),
      user: context.user,
    });
  },
  { minRole: "member" },
);

async function executeArchiveBoardItem(params: {
  itemId: string;
  dataRoomId: string;
  organizationId: string;
  actor: RoomActor;
  user: AuditUser;
  archivedAt: Date | null;
}): Promise<ActionOutcome<{ id: string }>> {
  const guard = await guardTaskMutation(
    params.dataRoomId,
    params.organizationId,
    params.actor,
  );
  if (!guard.ok) return guard.result;

  const existing = await db.query.dataRoomBoardItem.findFirst({
    columns: { id: true, title: true, archivedAt: true },
    where: {
      RAW: (t) =>
        itemInRoomWhere(
          params.itemId,
          params.dataRoomId,
          params.organizationId,
          t,
        ),
    },
  });

  if (!existing) {
    return { success: false, error: "Task not found" };
  }

  // Idempotent for retry/undo races.
  if ((existing.archivedAt !== null) === (params.archivedAt !== null)) {
    return { success: true, data: { id: existing.id } };
  }

  const childCount = await db.transaction(async (tx) => {
    await lockWritableRoomTx(tx, params.dataRoomId, params.organizationId);
    const [childRow] = await tx
      .select({ childCount: count() })
      .from(dataRoomBoardItem)
      .where(
        and(
          eq(dataRoomBoardItem.parentItemId, params.itemId),
          eq(dataRoomBoardItem.dataRoomId, params.dataRoomId),
        ),
      );
    const stamp = { archivedAt: params.archivedAt, updatedAt: new Date() };
    await tx
      .update(dataRoomBoardItem)
      .set(stamp)
      .where(
        and(
          eq(dataRoomBoardItem.id, params.itemId),
          eq(dataRoomBoardItem.dataRoomId, params.dataRoomId),
        ),
      );
    await tx
      .update(dataRoomBoardItem)
      .set(stamp)
      .where(
        and(
          eq(dataRoomBoardItem.parentItemId, params.itemId),
          eq(dataRoomBoardItem.dataRoomId, params.dataRoomId),
        ),
      );
    return Number(childRow?.childCount ?? 0);
  });

  const taskRef = { id: existing.id, title: existing.title };
  const auditCtx = {
    ...memberTaskContext(params.user, params.organizationId, params.dataRoomId),
    task: taskRef,
    childCount,
  };
  if (params.archivedAt) {
    auditTaskArchived(auditCtx);
  } else {
    auditTaskRestored(auditCtx);
  }

  return { success: true, data: { id: existing.id } };
}
export const archiveBoardItem = withActionAuthAndOrg<
  Record<string, unknown>,
  { id: string }
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<{ id: string }>> => {
    const parsed = parseParams(archiveBoardItemSchema, params);
    if (!parsed.ok) return parsed.result;

    const { itemId, dataRoomId } = parsed.data;

    return executeArchiveBoardItem({
      itemId,
      dataRoomId,
      organizationId: context.organization.id,
      actor: roomActor(context),
      user: context.user,
      archivedAt: new Date(),
    });
  },
  { minRole: "member" },
);
export const restoreBoardItem = withActionAuthAndOrg<
  Record<string, unknown>,
  { id: string }
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<{ id: string }>> => {
    const parsed = parseParams(restoreBoardItemSchema, params);
    if (!parsed.ok) return parsed.result;

    const { itemId, dataRoomId } = parsed.data;

    return executeArchiveBoardItem({
      itemId,
      dataRoomId,
      organizationId: context.organization.id,
      actor: roomActor(context),
      user: context.user,
      archivedAt: null,
    });
  },
  { minRole: "member" },
);
export const duplicateBoardItem = withActionAuthAndOrg<
  Record<string, unknown>,
  { id: string; title: string }
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<{ id: string; title: string }>> => {
    const parsed = parseParams(duplicateBoardItemSchema, params);
    if (!parsed.ok) return parsed.result;

    const { itemId, dataRoomId } = parsed.data;

    const organizationId = context.organization.id;

    const guard = await guardTaskMutation(
      dataRoomId,
      organizationId,
      roomActor(context),
    );
    if (!guard.ok) return guard.result;

    const source = await db.query.dataRoomBoardItem.findFirst({
      where: {
        RAW: (t) => itemInRoomWhere(itemId, dataRoomId, organizationId, t),
      },
      with: {
        dataRoomBoardItemAssignees: {
          columns: { userId: true },
        },
        dataRoomBoardItemActions: {
          columns: {
            type: true,
            linkName: true,
            linkUrl: true,
            documentId: true,
            uploadNodeId: true,
          },
          limit: 1,
        },
      },
    });

    if (!source) {
      return { success: false, error: "Task not found" };
    }

    if (source.archivedAt) {
      return {
        success: false,
        error: "Task is archived. Restore it to duplicate.",
      };
    }

    const assigneeIds = source.dataRoomBoardItemAssignees.map((a) => a.userId);
    const duplicateTitle = source.title.trim().endsWith("(copy)")
      ? source.title
      : `${source.title} (copy)`;
    const sourceAction = source.dataRoomBoardItemActions[0] ?? null;

    const result = await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, source.dataRoomId, organizationId);
      const orderIndex = await appendBoardKey(
        tx,
        appendScope(source.dataRoomId, source.sectionId, source.parentItemId),
      );

      const [duplicateItem] = await tx
        .insert(dataRoomBoardItem)
        .values({
          dataRoomId: source.dataRoomId,
          sectionId: source.sectionId,
          parentItemId: source.parentItemId,
          title: duplicateTitle,
          description: source.description,
          status: source.status,
          createdByUserId: context.user.id,
          startAt: source.startAt,
          dueAt: source.dueAt,
          orderIndex,
          completedAt: source.status === "COMPLETE" ? new Date() : null,
        })
        .returning({
          id: dataRoomBoardItem.id,
          title: dataRoomBoardItem.title,
        });
      if (!duplicateItem) {
        throw new Error("Failed to duplicate board item");
      }

      if (assigneeIds.length > 0) {
        await tx
          .insert(dataRoomBoardItemAssignee)
          .values(
            assigneeIds.map((userId) => ({
              itemId: duplicateItem.id,
              userId,
            })),
          )
          .onConflictDoNothing();
      }

      if (sourceAction) {
        await tx.insert(dataRoomBoardItemAction).values({
          itemId: duplicateItem.id,
          type: sourceAction.type,
          linkName: sourceAction.linkName,
          linkUrl: sourceAction.linkUrl,
          documentId: sourceAction.documentId,
          uploadNodeId: sourceAction.uploadNodeId,
        });
      }

      return duplicateItem;
    });

    auditTaskDuplicated({
      ...memberTaskContext(context.user, organizationId, dataRoomId),
      task: { id: result.id, title: result.title },
      sourceTaskId: itemId,
    });
    return { success: true, data: result };
  },
  { minRole: "member" },
);

/** Relative reorder in one order scope (section or subtasks). */
export const rebalanceBoardItem = withActionAuthAndOrg<
  Record<string, unknown>,
  void
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<void>> => {
    const parsed = parseParams(rebalanceBoardItemSchema, params);
    if (!parsed.ok) return parsed.result;

    const { itemId, overItemId, placeBefore, parentItemId, dataRoomId } =
      parsed.data;

    const organizationId = context.organization.id;

    const guard = await guardTaskMutation(
      dataRoomId,
      organizationId,
      roomActor(context),
    );
    if (!guard.ok) return guard.result;

    const [active, over] = await Promise.all(
      [itemId, overItemId].map((id) =>
        db.query.dataRoomBoardItem.findFirst({
          columns: {
            id: true,
            sectionId: true,
            parentItemId: true,
            archivedAt: true,
          },
          where: {
            RAW: (t) => itemInRoomWhere(id, dataRoomId, organizationId, t),
          },
        }),
      ),
    );

    if (!active || !over) {
      return {
        success: false,
        error: "Task is no longer here. Refresh and try again.",
      };
    }

    if (active.archivedAt || over.archivedAt) {
      return { success: false, error: ARCHIVED_TASK_ERROR };
    }

    const scope: BoardOrderScope = parentItemId
      ? { kind: "subtasks", dataRoomId, parentItemId }
      : {
          kind: "section",
          dataRoomId,
          sectionId: active.sectionId,
        };

    const sameScope = parentItemId
      ? active.parentItemId === parentItemId &&
        over.parentItemId === parentItemId
      : active.parentItemId === null &&
        over.parentItemId === null &&
        (active.sectionId ?? null) === (over.sectionId ?? null);

    if (!sameScope) {
      return {
        success: false,
        error: "Tasks can only be reordered within their group.",
      };
    }

    try {
      await db.transaction(async (tx) => {
        await lockWritableRoomTx(tx, scope.dataRoomId, organizationId);
        await insertBoardKey(tx, scope, active.id, over.id, placeBefore);
      });
    } catch (error) {
      if (error instanceof BoardOrderError) {
        return {
          success: false,
          error: "Order changed. Refresh and try again.",
        };
      }
      throw error;
    }

    return { success: true, data: undefined };
  },
  { minRole: "member" },
);
