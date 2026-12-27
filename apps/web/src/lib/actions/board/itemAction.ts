"use server";

import { z } from "zod";

import { and, db, eq, exists, isNull, sql } from "@hvelv/db";
import {
  dataRoomBoardItem,
  dataRoomBoardItemAction,
  node,
} from "@hvelv/db/schema";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { type BoardItemAction } from "@/features/datarooms/lib/boardItemAction";
import {
  deleteTaskActionSchema,
  upsertTaskActionSchema,
  type BoardItemActionType,
} from "@/features/datarooms/schemas/board";
import { firmClosed } from "@/features/datarooms/schemas/requests/requestStatus";
import { mapBoardItemAction } from "@/features/datarooms/server/mapItemAction";
import { getRoomFolderLabels } from "@/features/datarooms/server/queries/roomTasks";
import { supersedeOpen } from "@/features/datarooms/server/requests/submissions";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { DATAROOM_FOLDER_ROOT } from "@/features/sharing/shared/file-requests/destination/folders/folderLabels";
import {
  auditTaskActionDeleted,
  auditTaskActionUpserted,
  memberTaskContext,
} from "@/lib/audit/dataroomBoardAudit";
import { andAll } from "@/lib/db/sqlPredicates";

import {
  ARCHIVED_TASK_ERROR,
  itemInRoomWhere,
  parseParams,
  resolveTaskMutationScope,
  roomActor,
} from "./boardGuards";

function buildActionWrite(
  type: BoardItemActionType,
  fields: {
    linkName?: string | undefined;
    linkUrl?: string | undefined;
    documentId?: string | undefined;
    uploadNodeId?: string | undefined;
  },
) {
  switch (type) {
    case "LINK":
      return {
        type,
        linkName: fields.linkName ?? null,
        linkUrl: fields.linkUrl ?? null,
        documentId: null,
        uploadNodeId: null,
      };
    case "FILE_DOWNLOAD":
      return {
        type,
        linkName: null,
        linkUrl: null,
        documentId: fields.documentId ?? null,
        uploadNodeId: null,
      };
    case "FILE_UPLOAD":
      return {
        type,
        linkName: null,
        linkUrl: null,
        documentId: null,
        uploadNodeId:
          fields.uploadNodeId === DATAROOM_FOLDER_ROOT
            ? null
            : (fields.uploadNodeId ?? null),
      };
  }
}

async function assertTopLevelTask(
  itemId: string,
  dataRoomId: string,
  organizationId: string,
): Promise<ActionOutcome<{ id: string; parentItemId: string | null }>> {
  const item = await db.query.dataRoomBoardItem.findFirst({
    columns: { id: true, parentItemId: true, archivedAt: true },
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

  if (item.parentItemId) {
    return {
      success: false,
      error: "Actions can only be configured on top-level tasks",
    };
  }

  return { success: true, data: item };
}

async function validateActionFields(
  dataRoomId: string,
  organizationId: string,
  parsed: z.infer<typeof upsertTaskActionSchema>,
): Promise<ActionOutcome<void>> {
  switch (parsed.type) {
    case "LINK":
      return { success: true, data: undefined };
    case "FILE_DOWNLOAD": {
      // Document must live in this room, not just anywhere in the org.
      const docInRoom = await db.query.document.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.id, parsed.documentId),
              eq(t.organizationId, organizationId),
              exists(
                sql`(select 1 from ${node} where ${node.documentId} = ${t.id} and ${node.dataRoomId} = ${dataRoomId} and ${node.spaceType} = 'DATAROOM' and ${node.status} = 'active')`,
              ),
            ),
        },
      });
      if (!docInRoom) {
        return {
          success: false,
          error: "Document not found in this data room",
        };
      }
      return { success: true, data: undefined };
    }
    case "FILE_UPLOAD": {
      if (parsed.uploadNodeId === DATAROOM_FOLDER_ROOT) {
        return { success: true, data: undefined };
      }
      const dataRoomFolder = await db.query.node.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.id, parsed.uploadNodeId),
              eq(t.dataRoomId, dataRoomId),
              eq(t.spaceType, "DATAROOM"),
              eq(t.nodeType, "FOLDER"),
              eq(t.status, "active"),
            ),
        },
      });
      if (!dataRoomFolder) {
        return {
          success: false,
          error: "Folder not found in this data room",
        };
      }
      return { success: true, data: undefined };
    }
  }
}

export const upsertTaskAction = withActionAuthAndOrg<
  Record<string, unknown>,
  BoardItemAction
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<BoardItemAction>> => {
    const parsed = parseParams(upsertTaskActionSchema, params);
    if (!parsed.ok) return parsed.result;

    const input = parsed.data;
    const { itemId, dataRoomId, type } = input;

    const organizationId = context.organization.id;

    const mutationScope = await resolveTaskMutationScope({
      dataRoomId,
      organizationId,
      actor: roomActor(context),
    });
    if (!mutationScope.ok) return mutationScope.result;

    const taskScope = await assertTopLevelTask(
      itemId,
      dataRoomId,
      organizationId,
    );
    if (!taskScope.success) {
      return { success: false, error: taskScope.error };
    }

    const fieldCheck = await validateActionFields(
      dataRoomId,
      organizationId,
      input,
    );
    if (!fieldCheck.success) {
      return { success: false, error: fieldCheck.error };
    }

    const previous = await db.query.dataRoomBoardItemAction.findFirst({
      columns: {
        id: true,
        type: true,
        linkName: true,
        documentId: true,
        uploadNodeId: true,
      },
      where: { itemId },
    });

    const write = buildActionWrite(type, {
      linkName: input.type === "LINK" ? input.linkName : undefined,
      linkUrl: input.type === "LINK" ? input.linkUrl : undefined,
      documentId: input.type === "FILE_DOWNLOAD" ? input.documentId : undefined,
      uploadNodeId:
        input.type === "FILE_UPLOAD" ? input.uploadNodeId : undefined,
    });

    // Locked write: a firm-closed request's action is frozen (switching
    // type would otherwise silently clear its requestStatus gate).
    try {
      await db.transaction(async (tx) => {
        await lockWritableRoomTx(tx, dataRoomId, organizationId);
        const [locked] = await tx
          .select({ requestStatus: dataRoomBoardItem.requestStatus })
          .from(dataRoomBoardItem)
          .where(eq(dataRoomBoardItem.id, itemId))
          .for("update")
          .limit(1);
        if (!locked) throw new Error("Task not found");
        if (firmClosed(locked.requestStatus)) {
          throw new Error("This request is closed and can no longer be edited");
        }
        await tx
          .insert(dataRoomBoardItemAction)
          .values({
            itemId,
            ...write,
          })
          .onConflictDoUpdate({
            target: dataRoomBoardItemAction.itemId,
            set: {
              ...write,
              updatedAt: new Date(),
            },
          });

        // FILE_UPLOAD seeds requestStatus; LINK / FILE_DOWNLOAD need no gate.
        if (type === "FILE_UPLOAD") {
          await tx
            .update(dataRoomBoardItem)
            .set({
              requestStatus: "REQUESTED",
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(dataRoomBoardItem.id, itemId),
                eq(dataRoomBoardItem.dataRoomId, dataRoomId),
                isNull(dataRoomBoardItem.requestStatus),
              ),
            );
        } else {
          // Switching away from FILE_UPLOAD clears the viewer request gate
          // and supersedes live submissions so no orphan pendings remain.
          await tx
            .update(dataRoomBoardItem)
            .set({ requestStatus: null, updatedAt: new Date() })
            .where(
              and(
                eq(dataRoomBoardItem.id, itemId),
                eq(dataRoomBoardItem.dataRoomId, dataRoomId),
              ),
            );
          await supersedeOpen(tx, itemId, { kind: "all" });
        }
      });
    } catch (error) {
      return {
        success: false,
        error:
          error instanceof Error ? error.message : "Failed to save task action",
      };
    }

    const action = await db.query.dataRoomBoardItemAction.findFirst({
      columns: {
        id: true,
        type: true,
        linkName: true,
        linkUrl: true,
        documentId: true,
        uploadNodeId: true,
      },
      where: { itemId },
      with: {
        document: { columns: { id: true, name: true } },
        uploadNode: { columns: { id: true, name: true, parentId: true } },
      },
    });

    const folderLabels = await getRoomFolderLabels(
      dataRoomId,
      organizationId,
      action?.uploadNodeId ? [action.uploadNodeId] : [],
    );
    const mapped = mapBoardItemAction(action, folderLabels);
    if (!mapped) {
      return { success: false, error: "Failed to save task action" };
    }

    auditTaskActionUpserted({
      ...memberTaskContext(context.user, organizationId, dataRoomId),
      taskId: itemId,
      actionId: action?.id,
      actionType: type,
      previousActionType: previous?.type,
      linkName: action?.linkName,
      documentId: action?.documentId,
      uploadNodeId: action?.uploadNodeId,
    });

    return { success: true, data: mapped };
  },
  { minRole: "member" },
);

export const deleteTaskAction = withActionAuthAndOrg<
  Record<string, unknown>,
  void
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<void>> => {
    const parsed = parseParams(deleteTaskActionSchema, params);
    if (!parsed.ok) return parsed.result;

    const { itemId, dataRoomId } = parsed.data;

    const organizationId = context.organization.id;

    const mutationScope = await resolveTaskMutationScope({
      dataRoomId,
      organizationId,
      actor: roomActor(context),
    });
    if (!mutationScope.ok) return mutationScope.result;

    const taskScope = await assertTopLevelTask(
      itemId,
      dataRoomId,
      organizationId,
    );
    if (!taskScope.success) {
      return { success: false, error: taskScope.error };
    }

    // Locked: clearing the action of a firm-closed request would reopen
    // its compliance record — refuse like every other closed edit.
    let supersededSubmissionIds: string[] = [];
    try {
      await db.transaction(async (tx) => {
        await lockWritableRoomTx(tx, dataRoomId, organizationId);
        const [locked] = await tx
          .select({ requestStatus: dataRoomBoardItem.requestStatus })
          .from(dataRoomBoardItem)
          .where(eq(dataRoomBoardItem.id, itemId))
          .for("update")
          .limit(1);
        if (!locked) throw new Error("Task not found");
        if (firmClosed(locked.requestStatus)) {
          throw new Error("This request is closed and can no longer be edited");
        }
        await tx
          .delete(dataRoomBoardItemAction)
          .where(eq(dataRoomBoardItemAction.itemId, itemId));

        // Clearing the action drops upload requestStatus and supersedes
        // any live submissions so none strand as unreviewable pendings.
        await tx
          .update(dataRoomBoardItem)
          .set({ requestStatus: null, updatedAt: new Date() })
          .where(
            and(
              eq(dataRoomBoardItem.id, itemId),
              eq(dataRoomBoardItem.dataRoomId, dataRoomId),
            ),
          );
        supersededSubmissionIds = await supersedeOpen(tx, itemId, {
          kind: "all",
        });
      });
    } catch (error) {
      return {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to delete task action",
      };
    }

    auditTaskActionDeleted({
      ...memberTaskContext(context.user, organizationId, dataRoomId),
      taskId: itemId,
      submissionIds: supersededSubmissionIds,
    });

    return { success: true, data: undefined };
  },
  { minRole: "member" },
);
