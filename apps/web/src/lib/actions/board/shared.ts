import "server-only";

import { and, count, db, eq, exists, sql } from "@hvelv/db";
import {
  dataRoom,
  dataRoomBoardItem,
  dataRoomBoardItemComment,
  dataRoomBoardItemSubmission,
} from "@hvelv/db/schema";

import { type ActionOutcome } from "@/features/auth/server/flows/actionMiddleware";
import { type BoardItemAction } from "@/features/datarooms/lib/boardItemAction";
import {
  type BoardItemRequestStatus,
  type BoardItemStatus,
} from "@/features/datarooms/schemas/board";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { type AuditUser } from "@/lib/audit/auditActor";
import {
  auditTaskDeleted,
  memberTaskContext,
} from "@/lib/audit/dataroomBoardAudit";
import { andAll } from "@/lib/db/sqlPredicates";

import {
  ARCHIVED_TASK_ERROR,
  itemInRoomWhere,
  resolveTaskMutationScope,
  type RoomActor,
} from "./boardGuards";
import { type BoardOrderScope } from "./ordering";

export type BoardSubtaskRecord = {
  id: string;
  title: string;
  status: BoardItemStatus;
  orderIndex: string;
};

export type BoardItemSubmissionSummary = {
  id: string;
  documentId: string;
  documentName: string | null;
  viewerId: string;
  viewerEmail: string | null;
  linkId: string;
  linkName: string | null;
  status: "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "SUPERSEDED";
  rejectionReason: string | null;
  createdAt: string;
};

export type BoardItemRecord = {
  id: string;
  title: string;
  description: string | null;
  status: BoardItemStatus;
  requestStatus: BoardItemRequestStatus | null;
  assigneeIds: string[];
  startAt: string | null;
  dueAt: string | null;
  sectionId: string | null;
  archivedAt: string | null;
  createdAt: string;
  parentTask: { id: string; title: string } | null;
  action: BoardItemAction | null;
  submissions: BoardItemSubmissionSummary[];
};

export type BoardSectionRecord = {
  id: string;
  name: string;
  description: string | null;
  orderIndex: number;
};

export type BoardItemCommentCreated = {
  id: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  userId: string;
};

export type BoardItemCommentUpdated = {
  id: string;
  body: string;
  updatedAt: string;
};

export async function findBoardSectionInRoom(
  sectionId: string,
  dataRoomId: string,
) {
  return db.query.dataRoomBoardSection.findFirst({
    columns: { id: true, name: true, description: true },
    where: { id: sectionId, dataRoomId },
  });
}

export function toIsoString(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

export function guardTaskMutation(
  dataRoomId: string,
  organizationId: string,
  actor: RoomActor,
) {
  return resolveTaskMutationScope({ dataRoomId, organizationId, actor });
}

export function appendScope(
  dataRoomId: string,
  sectionId: string | null,
  parentItemId: string | null,
): BoardOrderScope {
  return parentItemId
    ? { kind: "subtasks", dataRoomId, parentItemId }
    : { kind: "section", dataRoomId, sectionId };
}

export async function findCommentInRoom(
  commentId: string,
  dataRoomId: string,
  organizationId: string,
) {
  return db.query.dataRoomBoardItemComment.findFirst({
    columns: { id: true, userId: true, itemId: true, body: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, commentId),
          exists(
            sql`(select 1 from ${dataRoomBoardItem} inner join ${dataRoom} on ${dataRoom.id} = ${dataRoomBoardItem.dataRoomId} where ${dataRoomBoardItem.id} = ${t.itemId} and ${dataRoomBoardItem.dataRoomId} = ${dataRoomId} and ${dataRoom.organizationId} = ${organizationId})`,
          ),
        ),
    },
    with: {
      dataRoomBoardItem: {
        columns: { archivedAt: true },
      },
    },
  });
}

export function assertCommentMutable(comment: {
  dataRoomBoardItem: { archivedAt: Date | null } | null;
}): ActionOutcome<never> | null {
  if (comment.dataRoomBoardItem?.archivedAt) {
    return { success: false, error: ARCHIVED_TASK_ERROR };
  }
  return null;
}
export async function executeDeleteBoardItem(params: {
  itemId: string;
  dataRoomId: string;
  organizationId: string;
  actor: RoomActor;
  user: AuditUser;
}): Promise<ActionOutcome<void>> {
  const guard = await guardTaskMutation(
    params.dataRoomId,
    params.organizationId,
    params.actor,
  );
  if (!guard.ok) return guard.result;

  const existing = await db.query.dataRoomBoardItem.findFirst({
    columns: { id: true, title: true },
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

  const snapshot = await db.transaction(async (tx) => {
    await lockWritableRoomTx(tx, params.dataRoomId, params.organizationId);
    const [subtasks] = await tx
      .select({ n: count() })
      .from(dataRoomBoardItem)
      .where(eq(dataRoomBoardItem.parentItemId, params.itemId));
    const [comments] = await tx
      .select({ n: count() })
      .from(dataRoomBoardItemComment)
      .where(eq(dataRoomBoardItemComment.itemId, params.itemId));
    const [submissions] = await tx
      .select({ n: count() })
      .from(dataRoomBoardItemSubmission)
      .where(eq(dataRoomBoardItemSubmission.itemId, params.itemId));
    await tx
      .delete(dataRoomBoardItem)
      .where(
        and(
          eq(dataRoomBoardItem.id, params.itemId),
          eq(dataRoomBoardItem.dataRoomId, params.dataRoomId),
        ),
      );
    return {
      subtaskCount: Number(subtasks?.n ?? 0),
      commentCount: Number(comments?.n ?? 0),
      submissionCount: Number(submissions?.n ?? 0),
    };
  });

  const cascadeMeta = {
    ...(snapshot.subtaskCount > 0
      ? { subtaskCount: snapshot.subtaskCount }
      : {}),
    ...(snapshot.commentCount > 0
      ? { commentCount: snapshot.commentCount }
      : {}),
    ...(snapshot.submissionCount > 0
      ? { submissionCount: snapshot.submissionCount }
      : {}),
  };

  auditTaskDeleted({
    ...memberTaskContext(params.user, params.organizationId, params.dataRoomId),
    task: { id: existing.id, title: existing.title },
    ...(Object.keys(cascadeMeta).length > 0 ? { metadata: cascadeMeta } : {}),
  });

  return { success: true, data: undefined };
}
