import "server-only";

import { waitUntil } from "@vercel/functions";

import { and, db, eq } from "@hvelv/db";
import { dataRoomBoardItemComment } from "@hvelv/db/schema";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import {
  createCommentSchema,
  deleteCommentSchema,
  updateCommentSchema,
} from "@/features/datarooms/schemas/board";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { notifyTaskCommented } from "@/features/notifications/server/emitters/board/tasks";
import { emit } from "@/features/notifications/server/emitters/run";
import {
  auditTaskCommentCreated,
  auditTaskCommentDeleted,
  auditTaskCommentUpdated,
  memberTaskContext,
} from "@/lib/audit/dataroomBoardAudit";
import { decText, encText } from "@/lib/crypto/encrypt";
import { sanitizeRichTextHtmlServer } from "@/lib/utils/sanitizeRichTextServer";

import {
  ARCHIVED_TASK_ERROR,
  itemInRoomWhere,
  parseParams,
  roomActor,
} from "./boardGuards";
import {
  assertCommentMutable,
  findCommentInRoom,
  guardTaskMutation,
  type BoardItemCommentCreated,
  type BoardItemCommentUpdated,
} from "./shared";

export const createBoardItemComment = withActionAuthAndOrg<
  Record<string, unknown>,
  BoardItemCommentCreated
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<BoardItemCommentCreated>> => {
    const parsed = parseParams(createCommentSchema, params);
    if (!parsed.ok) return parsed.result;

    const { itemId, dataRoomId, body } = parsed.data;

    const organizationId = context.organization.id;

    const guard = await guardTaskMutation(
      dataRoomId,
      organizationId,
      roomActor(context),
    );
    if (!guard.ok) return guard.result;

    const item = await db.query.dataRoomBoardItem.findFirst({
      columns: { id: true, archivedAt: true },
      where: {
        RAW: (t) => itemInRoomWhere(itemId, dataRoomId, organizationId, t),
      },
    });

    if (!item) {
      return { success: false, error: "Task not found" };
    }

    if (item.archivedAt) {
      return { success: false, error: ARCHIVED_TASK_ERROR };
    }

    // Sanitize once so stored and echoed bodies match.
    const cleanBody = sanitizeRichTextHtmlServer(body);

    // Same instant so new comments aren't flagged edited.
    const now = new Date();

    const [createdComment] = await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataRoomId, organizationId);
      return tx
        .insert(dataRoomBoardItemComment)
        .values({
          itemId,
          body: encText(cleanBody),
          userId: context.user.id,
          createdAt: now,
          updatedAt: now,
        })
        .returning({
          id: dataRoomBoardItemComment.id,
          createdAt: dataRoomBoardItemComment.createdAt,
          updatedAt: dataRoomBoardItemComment.updatedAt,
          userId: dataRoomBoardItemComment.userId,
        });
    });
    if (!createdComment) {
      return { success: false, error: "Failed to create comment" };
    }

    auditTaskCommentCreated({
      ...memberTaskContext(context.user, organizationId, dataRoomId),
      comment: {
        id: createdComment.id,
        taskId: itemId,
        bodyPreview: cleanBody,
      },
    });

    waitUntil(
      emit("task:commented", () => notifyTaskCommented(createdComment.id)),
    );

    return {
      success: true,
      data: {
        id: createdComment.id,
        body: cleanBody,
        createdAt: createdComment.createdAt.toISOString(),
        updatedAt: createdComment.updatedAt.toISOString(),
        userId: context.user.id,
      },
    };
  },
  { minRole: "member" },
);
export const updateBoardItemComment = withActionAuthAndOrg<
  Record<string, unknown>,
  BoardItemCommentUpdated
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<BoardItemCommentUpdated>> => {
    const parsed = parseParams(updateCommentSchema, params);
    if (!parsed.ok) return parsed.result;

    const { commentId, dataRoomId, body } = parsed.data;

    const organizationId = context.organization.id;

    const guard = await guardTaskMutation(
      dataRoomId,
      organizationId,
      roomActor(context),
    );
    if (!guard.ok) return guard.result;

    const comment = await findCommentInRoom(
      commentId,
      dataRoomId,
      organizationId,
    );

    if (!comment) {
      return { success: false, error: "Comment not found" };
    }

    if (comment.userId !== context.user.id) {
      return { success: false, error: "Not allowed" };
    }

    const frozen = assertCommentMutable(comment);
    if (frozen) return frozen;

    const cleanBody = sanitizeRichTextHtmlServer(body);

    const [updatedComment] = await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataRoomId, organizationId);
      return tx
        .update(dataRoomBoardItemComment)
        .set({
          body: encText(cleanBody),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(dataRoomBoardItemComment.id, commentId),
            eq(dataRoomBoardItemComment.itemId, comment.itemId),
          ),
        )
        .returning({
          id: dataRoomBoardItemComment.id,
          updatedAt: dataRoomBoardItemComment.updatedAt,
        });
    });
    if (!updatedComment) {
      return { success: false, error: "Failed to update comment" };
    }

    auditTaskCommentUpdated({
      ...memberTaskContext(context.user, organizationId, dataRoomId),
      comment: {
        id: updatedComment.id,
        taskId: comment.itemId,
        bodyPreview: cleanBody,
      },
      previousBodyPreview: comment.body ? decText(comment.body) : undefined,
    });

    return {
      success: true,
      data: {
        id: updatedComment.id,
        body: cleanBody,
        updatedAt: updatedComment.updatedAt.toISOString(),
      },
    };
  },
  { minRole: "member" },
);
export const deleteBoardItemComment = withActionAuthAndOrg<
  Record<string, unknown>,
  { id: string }
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<{ id: string }>> => {
    const parsed = parseParams(deleteCommentSchema, params);
    if (!parsed.ok) return parsed.result;

    const { commentId, dataRoomId } = parsed.data;

    const organizationId = context.organization.id;

    const guard = await guardTaskMutation(
      dataRoomId,
      organizationId,
      roomActor(context),
    );
    if (!guard.ok) return guard.result;

    const comment = await findCommentInRoom(
      commentId,
      dataRoomId,
      organizationId,
    );

    if (!comment) {
      return { success: false, error: "Comment not found" };
    }

    if (comment.userId !== context.user.id) {
      return { success: false, error: "Not allowed" };
    }

    const frozen = assertCommentMutable(comment);
    if (frozen) return frozen;

    await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataRoomId, organizationId);
      await tx
        .delete(dataRoomBoardItemComment)
        .where(
          and(
            eq(dataRoomBoardItemComment.id, commentId),
            eq(dataRoomBoardItemComment.itemId, comment.itemId),
          ),
        );
    });

    auditTaskCommentDeleted({
      ...memberTaskContext(context.user, organizationId, dataRoomId),
      comment: {
        id: commentId,
        taskId: comment.itemId,
        bodyPreview: comment.body ? decText(comment.body) : undefined,
      },
    });

    return { success: true, data: { id: commentId } };
  },
  { minRole: "member" },
);
