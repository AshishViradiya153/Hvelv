import "server-only";

import { waitUntil } from "@vercel/functions";

import { and, db, eq, inArray } from "@hvelv/db";
import {
  dataRoomBoardItem,
  dataRoomBoardItemAssignee,
  dataRoomBoardItemSubmission,
} from "@hvelv/db/schema";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { isAdmin } from "@/features/auth/shared/roles";
import { updateBoardItemSchema } from "@/features/datarooms/schemas/board";
import { firmClosed } from "@/features/datarooms/schemas/requests/requestStatus";
import { SUPERSEDABLE_SUBS } from "@/features/datarooms/schemas/requests/submissionScope";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import {
  notifyTaskAssigned,
  notifyTaskStatus,
} from "@/features/notifications/server/emitters/board/tasks";
import { emit } from "@/features/notifications/server/emitters/run";
import {
  auditTaskUpdated,
  memberTaskContext,
} from "@/lib/audit/dataroomBoardAudit";

import {
  ARCHIVED_TASK_ERROR,
  itemInRoomWhere,
  normalizeAssigneeIds,
  parseParams,
  roomActor,
  validateAssignees,
} from "./boardGuards";
import { appendBoardKey } from "./ordering";
import { findBoardSectionInRoom, guardTaskMutation } from "./shared";

class BoardItemStateError extends Error {}

export const updateBoardItem = withActionAuthAndOrg<
  Record<string, unknown>,
  { id: string; title: string }
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<{ id: string; title: string }>> => {
    const parsed = parseParams(updateBoardItemSchema, params);
    if (!parsed.ok) return parsed.result;

    const {
      itemId,
      dataRoomId,
      title,
      description,
      status,
      assigneeIds: rawAssigneeIds,
      startAt,
      dueAt,
      sectionId,
      requestStatus,
    } = parsed.data;

    const organizationId = context.organization.id;

    const guard = await guardTaskMutation(
      dataRoomId,
      organizationId,
      roomActor(context),
    );
    if (!guard.ok) return guard.result;

    const existing = await db.query.dataRoomBoardItem.findFirst({
      columns: {
        id: true,
        title: true,
        description: true,
        startAt: true,
        dueAt: true,
        status: true,
        requestStatus: true,
        sectionId: true,
        parentItemId: true,
        archivedAt: true,
      },
      with: {
        dataRoomBoardItemAssignees: { columns: { userId: true } },
      },
      where: {
        RAW: (t) => itemInRoomWhere(itemId, dataRoomId, organizationId, t),
      },
    });

    if (!existing) {
      return { success: false, error: "Task not found" };
    }

    if (existing.archivedAt) {
      return { success: false, error: ARCHIVED_TASK_ERROR };
    }

    const assigneeIds =
      rawAssigneeIds === undefined
        ? undefined
        : normalizeAssigneeIds(rawAssigneeIds);

    if (assigneeIds !== undefined) {
      const assigneeCheck = await validateAssignees(
        organizationId,
        assigneeIds,
      );
      if (!assigneeCheck.success) {
        return { success: false, error: assigneeCheck.error };
      }
    }

    const parsedStartAt =
      startAt === undefined ? undefined : startAt ? new Date(startAt) : null;
    const parsedDueAt =
      dueAt === undefined ? undefined : dueAt ? new Date(dueAt) : null;

    const effectiveStartAt =
      parsedStartAt !== undefined ? parsedStartAt : existing.startAt;
    const effectiveDueAt =
      parsedDueAt !== undefined ? parsedDueAt : existing.dueAt;

    if (
      effectiveStartAt &&
      effectiveDueAt &&
      effectiveDueAt < effectiveStartAt
    ) {
      return {
        success: false,
        error: "Due date must be on or after the start date",
      };
    }

    if (sectionId !== undefined && sectionId !== null) {
      const section = await findBoardSectionInRoom(sectionId, dataRoomId);
      if (!section) {
        return { success: false, error: "Section not found" };
      }
    }

    const result = await db
      .transaction(async (tx) => {
        await lockWritableRoomTx(tx, dataRoomId, organizationId);
        const lockedRows = await tx
          .select({
            id: dataRoomBoardItem.id,
            requestStatus: dataRoomBoardItem.requestStatus,
            archivedAt: dataRoomBoardItem.archivedAt,
          })
          .from(dataRoomBoardItem)
          .where(
            itemInRoomWhere(
              itemId,
              dataRoomId,
              organizationId,
              dataRoomBoardItem,
            ),
          )
          .for("update");

        const locked = lockedRows[0];

        if (!locked) {
          throw new BoardItemStateError("Task not found");
        }
        if (locked.archivedAt) {
          throw new BoardItemStateError(ARCHIVED_TASK_ERROR);
        }
        if (
          requestStatus !== undefined &&
          requestStatus !== "CANCELLED" &&
          firmClosed(locked.requestStatus)
        ) {
          throw new BoardItemStateError(
            "This request is closed and can no longer be reopened",
          );
        }
        // Firm-closed requests are final records: no content edits, only
        // the CANCELLED transition above (reorder stays presentation-only).
        const isPureCancel =
          requestStatus === "CANCELLED" &&
          title === undefined &&
          description === undefined &&
          status === undefined &&
          rawAssigneeIds === undefined &&
          startAt === undefined &&
          dueAt === undefined &&
          sectionId === undefined;
        // Firm-closed requests are compliance records: the only permitted
        // mutation is a pure cancel, and only with reviewer permission.
        if (firmClosed(locked.requestStatus)) {
          if (!isPureCancel) {
            throw new BoardItemStateError(
              "This request is closed and can no longer be edited",
            );
          }
          if (!isAdmin(context.role)) {
            throw new BoardItemStateError(
              "Only reviewers can cancel a closed request",
            );
          }
        }

        // Request-status transitions finalize/cancel viewer requests and
        // supersede submissions: reviewer-only, like waive/close/review.
        if (requestStatus !== undefined && !isAdmin(context.role)) {
          throw new BoardItemStateError(
            "Only reviewers can change request status",
          );
        }

        const updateFields: Partial<typeof dataRoomBoardItem.$inferInsert> = {
          updatedAt: new Date(),
        };

        if (title !== undefined) updateFields.title = title;
        if (description !== undefined) updateFields.description = description;
        if (status !== undefined) {
          updateFields.status = status;
          updateFields.completedAt = status === "COMPLETE" ? new Date() : null;
        }
        if (requestStatus !== undefined) {
          updateFields.requestStatus = requestStatus;
          if (requestStatus === "CANCELLED") {
            updateFields.status = "CANCELLED";
            updateFields.completedAt = new Date();
            await tx
              .update(dataRoomBoardItemSubmission)
              .set({ status: "SUPERSEDED" })
              .where(
                and(
                  eq(dataRoomBoardItemSubmission.itemId, itemId),
                  inArray(dataRoomBoardItemSubmission.status, [
                    ...SUPERSEDABLE_SUBS,
                  ]),
                ),
              );
          }
          if (requestStatus === "REQUESTED") {
            updateFields.status = "OPEN";
            updateFields.completedAt = null;
            // Reopen clears prior review outcomes.
            await tx
              .update(dataRoomBoardItemSubmission)
              .set({ status: "SUPERSEDED" })
              .where(
                and(
                  eq(dataRoomBoardItemSubmission.itemId, itemId),
                  inArray(dataRoomBoardItemSubmission.status, [
                    ...SUPERSEDABLE_SUBS,
                    "APPROVED",
                  ]),
                ),
              );
          }
        }
        if (parsedStartAt !== undefined) updateFields.startAt = parsedStartAt;
        if (parsedDueAt !== undefined) updateFields.dueAt = parsedDueAt;

        if (sectionId !== undefined && existing.parentItemId === null) {
          const targetSectionId = sectionId;
          if (targetSectionId !== existing.sectionId) {
            updateFields.orderIndex = await appendBoardKey(tx, {
              kind: "section",
              dataRoomId,
              sectionId: targetSectionId,
            });
          }
          updateFields.sectionId = targetSectionId;
        }

        const [updatedItem] = await tx
          .update(dataRoomBoardItem)
          .set(updateFields)
          .where(
            and(
              eq(dataRoomBoardItem.id, itemId),
              eq(dataRoomBoardItem.dataRoomId, dataRoomId),
            ),
          )
          .returning({
            id: dataRoomBoardItem.id,
            title: dataRoomBoardItem.title,
          });
        if (!updatedItem) {
          throw new Error("Failed to update board item");
        }

        if (assigneeIds !== undefined) {
          await tx
            .delete(dataRoomBoardItemAssignee)
            .where(eq(dataRoomBoardItemAssignee.itemId, itemId));
          if (assigneeIds.length > 0) {
            await tx
              .insert(dataRoomBoardItemAssignee)
              .values(
                assigneeIds.map((userId) => ({
                  itemId,
                  userId,
                })),
              )
              .onConflictDoNothing();
          }
        }

        return updatedItem;
      })
      .catch((error: unknown) => {
        if (error instanceof BoardItemStateError) {
          return { stateError: error.message } as const;
        }
        throw error;
      });

    if ("stateError" in result) {
      return { success: false as const, error: result.stateError };
    }
    const newlyAssigned =
      assigneeIds === undefined
        ? []
        : assigneeIds.filter(
            (id) =>
              !existing.dataRoomBoardItemAssignees.some((a) => a.userId === id),
          );
    if (newlyAssigned.length > 0) {
      waitUntil(
        emit("task:assigned", () =>
          notifyTaskAssigned(result.id, newlyAssigned, context.user.id),
        ),
      );
    }
    if (status !== undefined && status !== existing.status) {
      waitUntil(
        emit("task:status", () =>
          notifyTaskStatus(result.id, status, context.user.id),
        ),
      );
    }

    const previousAssigneeIds = existing.dataRoomBoardItemAssignees
      .map((a) => a.userId)
      .sort();
    const nextAssigneeIds = assigneeIds?.slice().sort();
    const previousAssigneeSet = new Set(previousAssigneeIds);
    const nextAssigneeSet = nextAssigneeIds ? new Set(nextAssigneeIds) : null;
    const assigneesAdded =
      nextAssigneeIds?.filter((id) => !previousAssigneeSet.has(id)) ?? [];
    const assigneesRemoved = nextAssigneeSet
      ? previousAssigneeIds.filter((id) => !nextAssigneeSet.has(id))
      : [];

    const changes: Record<string, unknown> = {};
    if (title !== undefined && title !== existing.title) {
      changes["title"] = { previous: existing.title, current: title };
    }
    if (description !== undefined && description !== existing.description) {
      // Descriptions are long rich text: record sizes, not content.
      changes["description"] = {
        previousLength: existing.description?.length ?? 0,
        currentLength: description?.length ?? 0,
      };
    }
    if (status !== undefined && status !== existing.status) {
      changes["status"] = { previous: existing.status, current: status };
    }
    if (
      requestStatus !== undefined &&
      requestStatus !== existing.requestStatus
    ) {
      changes["requestStatus"] = {
        previous: existing.requestStatus,
        current: requestStatus,
      };
    }
    if (
      parsedStartAt !== undefined &&
      (parsedStartAt?.getTime() ?? null) !==
        (existing.startAt?.getTime() ?? null)
    ) {
      changes["startAt"] = {
        previous: existing.startAt?.toISOString() ?? null,
        current: parsedStartAt?.toISOString() ?? null,
      };
    }
    if (
      parsedDueAt !== undefined &&
      (parsedDueAt?.getTime() ?? null) !== (existing.dueAt?.getTime() ?? null)
    ) {
      changes["dueAt"] = {
        previous: existing.dueAt?.toISOString() ?? null,
        current: parsedDueAt?.toISOString() ?? null,
      };
    }
    if (
      sectionId !== undefined &&
      existing.parentItemId === null &&
      sectionId !== existing.sectionId
    ) {
      changes["sectionId"] = {
        previous: existing.sectionId,
        current: sectionId,
      };
    }
    if (assigneesAdded.length > 0 || assigneesRemoved.length > 0) {
      changes["assignees"] = {
        added: assigneesAdded,
        removed: assigneesRemoved,
      };
    }
    if (Object.keys(changes).length > 0) {
      auditTaskUpdated({
        ...memberTaskContext(context.user, organizationId, dataRoomId),
        task: { id: result.id, title: result.title },
        metadata: changes,
      });
    }
    return { success: true, data: result };
  },
  { minRole: "member" },
);
