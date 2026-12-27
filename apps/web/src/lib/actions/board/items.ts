import "server-only";

import { waitUntil } from "@vercel/functions";

import { and, db, eq } from "@hvelv/db";
import {
  dataRoomBoardItem,
  dataRoomBoardItemAssignee,
  dataRoomBoardSection,
} from "@hvelv/db/schema";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import {
  boardItemStatusSchema,
  createBoardItemSchema,
  getBoardItemSchema,
} from "@/features/datarooms/schemas/board";
import { mapBoardItemAction } from "@/features/datarooms/server/mapItemAction";
import { getRoomFolderLabels } from "@/features/datarooms/server/queries/roomTasks";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { notifyTaskAssigned } from "@/features/notifications/server/emitters/board/tasks";
import { emit } from "@/features/notifications/server/emitters/run";
import { ApiError } from "@/lib/api/errors";
import {
  auditTaskCreated,
  memberTaskContext,
} from "@/lib/audit/dataroomBoardAudit";

import {
  itemInRoomWhere,
  normalizeAssigneeIds,
  parentItemInRoomWhere,
  parseParams,
  resolveRoomScope,
  roomActor,
  validateAssignees,
} from "./boardGuards";
import { appendBoardKey } from "./ordering";
import {
  appendScope,
  findBoardSectionInRoom,
  guardTaskMutation,
  toIsoString,
  type BoardItemRecord,
} from "./shared";

export const createBoardItem = withActionAuthAndOrg<
  Record<string, unknown>,
  { id: string; title: string }
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<{ id: string; title: string }>> => {
    const parsed = parseParams(createBoardItemSchema, params);
    if (!parsed.ok) return parsed.result;

    const {
      title,
      description,
      status = "OPEN",
      assigneeIds: rawAssigneeIds,
      startAt,
      dueAt,
      sectionId,
      parentItemId,
      dataRoomId,
    } = parsed.data;

    const organizationId = context.organization.id;

    const guard = await guardTaskMutation(
      dataRoomId,
      organizationId,
      roomActor(context),
    );
    if (!guard.ok) return guard.result;

    const assigneeIds = normalizeAssigneeIds(rawAssigneeIds);

    const assigneeCheck = await validateAssignees(organizationId, assigneeIds);
    if (!assigneeCheck.success) {
      return { success: false, error: assigneeCheck.error };
    }

    if (sectionId) {
      const section = await findBoardSectionInRoom(sectionId, dataRoomId);
      if (!section) {
        return { success: false, error: "Section not found" };
      }
    }

    const parsedStartAt = startAt ? new Date(startAt) : null;
    const parsedDueAt = dueAt ? new Date(dueAt) : null;

    if (parsedStartAt && parsedDueAt && parsedDueAt < parsedStartAt) {
      return {
        success: false,
        error: "Due date must be on or after the start date",
      };
    }

    let resolvedSectionId = sectionId ?? null;
    let resolvedParentItemId: string | null = null;

    if (parentItemId) {
      const parentItem = await db.query.dataRoomBoardItem.findFirst({
        columns: {
          id: true,
          sectionId: true,
          parentItemId: true,
          archivedAt: true,
        },
        where: {
          RAW: (t) =>
            parentItemInRoomWhere(parentItemId, dataRoomId, organizationId, t),
        },
      });

      if (!parentItem) {
        return { success: false, error: "Parent task not found" };
      }

      if (parentItem.archivedAt) {
        return {
          success: false,
          error: "Parent task is archived. Restore it first.",
        };
      }

      if (parentItem.parentItemId) {
        return {
          success: false,
          error: "Subtasks can only be added to top-level tasks",
        };
      }

      resolvedSectionId = parentItem.sectionId;
      resolvedParentItemId = parentItem.id;
    }

    const result = await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataRoomId, organizationId);
      // Re-validate parent/section under locks: pre-tx checks race with
      // archive/move/delete of the parent between check and insert.
      if (resolvedParentItemId) {
        const [lockedParent] = await tx
          .select({
            archivedAt: dataRoomBoardItem.archivedAt,
            parentItemId: dataRoomBoardItem.parentItemId,
          })
          .from(dataRoomBoardItem)
          .where(eq(dataRoomBoardItem.id, resolvedParentItemId))
          .for("update")
          .limit(1);
        if (!lockedParent) {
          throw new ApiError({
            code: "not_found",
            message: "Parent task not found",
          });
        }
        if (lockedParent.archivedAt) {
          throw new ApiError({
            code: "bad_request",
            message: "Parent task is archived. Restore it first.",
          });
        }
        if (lockedParent.parentItemId) {
          throw new ApiError({
            code: "bad_request",
            message: "Subtasks can only be added to top-level tasks",
          });
        }
      } else if (resolvedSectionId) {
        const [lockedSection] = await tx
          .select({ id: dataRoomBoardSection.id })
          .from(dataRoomBoardSection)
          .where(
            and(
              eq(dataRoomBoardSection.id, resolvedSectionId),
              eq(dataRoomBoardSection.dataRoomId, dataRoomId),
            ),
          )
          .for("update")
          .limit(1);
        if (!lockedSection) {
          throw new ApiError({
            code: "not_found",
            message: "Section not found",
          });
        }
      }
      const orderIndex = await appendBoardKey(
        tx,
        appendScope(dataRoomId, resolvedSectionId, resolvedParentItemId),
      );

      const [createdItem] = await tx
        .insert(dataRoomBoardItem)
        .values({
          dataRoomId,
          sectionId: resolvedSectionId,
          parentItemId: resolvedParentItemId,
          title,
          description: description ?? null,
          status,
          createdByUserId: context.user.id,
          startAt: parsedStartAt,
          dueAt: parsedDueAt,
          orderIndex,
          completedAt: status === "COMPLETE" ? new Date() : null,
        })
        .returning({
          id: dataRoomBoardItem.id,
          title: dataRoomBoardItem.title,
        });
      if (!createdItem) {
        throw new Error("Failed to create board item");
      }

      if (assigneeIds.length > 0) {
        await tx
          .insert(dataRoomBoardItemAssignee)
          .values(
            assigneeIds.map((userId) => ({
              itemId: createdItem.id,
              userId,
            })),
          )
          .onConflictDoNothing();
      }

      return createdItem;
    });

    if (assigneeIds.length > 0) {
      const itemId = result.id;
      waitUntil(
        emit("task:assigned", () =>
          notifyTaskAssigned(itemId, assigneeIds, context.user.id),
        ),
      );
    }

    auditTaskCreated({
      ...memberTaskContext(context.user, organizationId, dataRoomId),
      task: { id: result.id, title },
    });
    return { success: true, data: result };
  },
  { minRole: "member" },
);
export const getBoardItem = withActionAuthAndOrg<
  Record<string, unknown>,
  BoardItemRecord
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<BoardItemRecord>> => {
    const parsed = parseParams(getBoardItemSchema, params);
    if (!parsed.ok) return parsed.result;

    const { itemId, dataRoomId } = parsed.data;

    const organizationId = context.organization.id;

    // Reads stay available on downgraded plans and archived rooms.
    const roomScope = await resolveRoomScope(
      dataRoomId,
      organizationId,
      roomActor(context),
    );
    if (!roomScope.ok) return roomScope.result;

    const item = await db.query.dataRoomBoardItem.findFirst({
      columns: {
        id: true,
        title: true,
        description: true,
        status: true,
        requestStatus: true,
        startAt: true,
        dueAt: true,
        sectionId: true,
        archivedAt: true,
        createdAt: true,
      },
      where: {
        RAW: (t) => itemInRoomWhere(itemId, dataRoomId, organizationId, t),
      },
      with: {
        dataRoomBoardItem: {
          columns: {
            id: true,
            title: true,
          },
        },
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
          with: {
            document: {
              columns: { id: true, name: true },
            },
            uploadNode: {
              columns: { id: true, name: true, parentId: true },
            },
          },
          limit: 1,
        },
        dataRoomBoardItemSubmissions: {
          columns: {
            id: true,
            documentId: true,
            viewerId: true,
            linkId: true,
            status: true,
            rejectionReason: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          limit: 50,
          with: {
            document: {
              columns: { id: true, name: true },
            },
            Viewer: {
              columns: { email: true },
            },
            Link: {
              columns: { name: true },
            },
          },
        },
      },
    });

    if (!item) {
      return { success: false, error: "Task not found" };
    }

    // Pending submissions beyond the recent-50 window still need review:
    // fetch them separately so the limit cannot clip them away.
    const pendingSubmissions =
      await db.query.dataRoomBoardItemSubmission.findMany({
        columns: {
          id: true,
          documentId: true,
          viewerId: true,
          linkId: true,
          status: true,
          rejectionReason: true,
          createdAt: true,
        },
        where: {
          itemId: item.id,
          status: "PENDING_REVIEW",
        },
        orderBy: { createdAt: "desc" },
        limit: 50,
        with: {
          document: {
            columns: { id: true, name: true },
          },
          Viewer: {
            columns: { email: true },
          },
          Link: {
            columns: { name: true },
          },
        },
      });

    const uploadNodeId = item.dataRoomBoardItemActions[0]?.uploadNodeId ?? null;
    const folderLabels = await getRoomFolderLabels(
      dataRoomId,
      organizationId,
      uploadNodeId ? [uploadNodeId] : [],
    );

    const actionRow = item.dataRoomBoardItemActions[0] ?? null;

    return {
      success: true,
      data: {
        id: item.id,
        title: item.title,
        description: item.description,
        status: boardItemStatusSchema.parse(item.status),
        requestStatus: item.requestStatus,
        assigneeIds: item.dataRoomBoardItemAssignees.map(
          (assignee) => assignee.userId,
        ),
        startAt: toIsoString(item.startAt),
        dueAt: toIsoString(item.dueAt),
        sectionId: item.sectionId,
        archivedAt: toIsoString(item.archivedAt),
        createdAt: item.createdAt.toISOString(),
        parentTask: item.dataRoomBoardItem
          ? {
              id: item.dataRoomBoardItem.id,
              title: item.dataRoomBoardItem.title,
            }
          : null,
        action: mapBoardItemAction(actionRow, folderLabels),
        submissions: (() => {
          const pendingIds = new Set(pendingSubmissions.map((s) => s.id));
          const mergedSubmissions = [
            ...pendingSubmissions,
            ...item.dataRoomBoardItemSubmissions.filter(
              (s) => !pendingIds.has(s.id),
            ),
          ].slice(0, 50);
          const rows = mergedSubmissions.map((sub) => ({
            id: sub.id,
            documentId: sub.documentId,
            documentName: sub.document.name,
            viewerId: sub.viewerId,
            viewerEmail: sub.Viewer.email,
            linkId: sub.linkId,
            linkName: sub.Link.name ?? null,
            status: sub.status,
            rejectionReason: sub.rejectionReason,
            createdAt: sub.createdAt.toISOString(),
          }));
          // PENDING_REVIEW first so review isn't clipped.
          rows.sort((a, b) => {
            const ap = a.status === "PENDING_REVIEW" ? 0 : 1;
            const bp = b.status === "PENDING_REVIEW" ? 0 : 1;
            if (ap !== bp) return ap - bp;
            return b.createdAt.localeCompare(a.createdAt);
          });
          return rows;
        })(),
      },
    };
  },
  { minRole: "member" },
);
