import "server-only";

import { waitUntil } from "@vercel/functions";

import { db } from "@hvelv/db";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import {
  closeBoardRequestSchema,
  reviewBoardSubmissionSchema,
  startBoardReviewSchema,
  waiveBoardItemSchema,
  type BoardItemRequestStatus,
} from "@/features/datarooms/schemas/board";
import { emit } from "@/features/notifications/server/emitters/run";
import { publicErrorMessage } from "@/lib/api/errors";
import {
  auditTaskSubmissionClosed,
  auditTaskSubmissionReviewed,
  auditTaskSubmissionUnderReview,
  auditTaskSubmissionWaived,
  memberTaskContext,
} from "@/lib/audit/dataroomBoardAudit";
import { emitWebhook } from "@/lib/webhooks/emit";

import { parseParams, roomActor } from "./boardGuards";
import { guardTaskMutation } from "./shared";

export const startBoardReview = withActionAuthAndOrg<
  Record<string, unknown>,
  { requestStatus: BoardItemRequestStatus }
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<{ requestStatus: BoardItemRequestStatus }>> => {
    const parsed = parseParams(startBoardReviewSchema, params);
    if (!parsed.ok) return parsed.result;

    const { itemId, dataRoomId } = parsed.data;
    const organizationId = context.organization.id;

    const guard = await guardTaskMutation(
      dataRoomId,
      organizationId,
      roomActor(context),
    );
    if (!guard.ok) return guard.result;

    const { markUnderReview } =
      await import("@/features/datarooms/server/requests/submissions");
    const marked = await markUnderReview({
      itemId,
      dataRoomId,
      organizationId,
    });
    if (!marked) {
      return { success: false, error: "Task not found" };
    }
    if (marked.changed) {
      auditTaskSubmissionUnderReview({
        ...memberTaskContext(context.user, organizationId, dataRoomId),
        taskId: itemId,
        submissionIds: marked.pendingSubmissionIds,
      });
    }
    return { success: true, data: marked };
  },
  { minRole: "admin" },
);
export const reviewBoardSubmission = withActionAuthAndOrg<
  Record<string, unknown>,
  { itemId: string; requestStatus: BoardItemRequestStatus }
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<
    ActionOutcome<{ itemId: string; requestStatus: BoardItemRequestStatus }>
  > => {
    const parsed = parseParams(reviewBoardSubmissionSchema, params);
    if (!parsed.ok) return parsed.result;

    const { submissionId, dataRoomId, decision, reason } = parsed.data;
    const organizationId = context.organization.id;

    const guard = await guardTaskMutation(
      dataRoomId,
      organizationId,
      roomActor(context),
    );
    if (!guard.ok) return guard.result;

    try {
      const { reviewSubmission } =
        await import("@/features/datarooms/server/requests/submissions");
      // Webhook emit shares the mutation tx: crash between commit and
      // emit must not lose the event (no post-commit swallow).
      const result = await db.transaction(async (tx) => {
        const r = await reviewSubmission({
          submissionId,
          dataRoomId,
          organizationId,
          reviewerUserId: context.user.id,
          decision,
          reason,
          tx,
        });
        await emitWebhook({
          tx,
          organizationId,
          operation: {
            object: "dataroom",
            action: decision === "approve" ? "task_approved" : "task_rejected",
          },
          record: {
            organization_id: organizationId,
            dataroom: { id: dataRoomId },
            item: { id: r.itemId },
            submission: { id: submissionId },
            reviewer: { id: context.user.id },
          },
          userId: context.user.id,
        });
        return r;
      });
      auditTaskSubmissionReviewed({
        ...memberTaskContext(context.user, organizationId, dataRoomId),
        submissionId,
        taskId: result.itemId,
        decision,
        reason,
      });
      waitUntil(
        emit("submission:reviewed", () =>
          import("@/features/notifications/server/emitters").then(
            ({ notifySubmissionReviewed }) =>
              notifySubmissionReviewed(submissionId, decision, context.user.id),
          ),
        ),
      );
      return { success: true, data: result };
    } catch (error) {
      return {
        success: false,
        error: publicErrorMessage(error, "Review failed", "board:review"),
      };
    }
  },
  { minRole: "admin" },
);
export const waiveBoardItem = withActionAuthAndOrg<
  Record<string, unknown>,
  { requestStatus: BoardItemRequestStatus }
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<{ requestStatus: BoardItemRequestStatus }>> => {
    const parsed = parseParams(waiveBoardItemSchema, params);
    if (!parsed.ok) return parsed.result;

    const { itemId, dataRoomId } = parsed.data;
    const organizationId = context.organization.id;

    const guard = await guardTaskMutation(
      dataRoomId,
      organizationId,
      roomActor(context),
    );
    if (!guard.ok) return guard.result;

    try {
      const { waiveRequest } =
        await import("@/features/datarooms/server/requests/submissions");
      const result = await db.transaction(async (tx) => {
        const r = await waiveRequest({
          itemId,
          dataRoomId,
          organizationId,
          tx,
        });
        await emitWebhook({
          tx,
          organizationId,
          operation: { object: "dataroom", action: "task_waived" },
          record: {
            organization_id: organizationId,
            dataroom: { id: dataRoomId },
            item: { id: itemId },
            reviewer: { id: context.user.id },
          },
          userId: context.user.id,
        });
        return r;
      });
      auditTaskSubmissionWaived({
        ...memberTaskContext(context.user, organizationId, dataRoomId),
        taskId: itemId,
        submissionIds: result.supersededSubmissionIds,
      });
      return { success: true, data: result };
    } catch (error) {
      return {
        success: false,
        error: publicErrorMessage(error, "Waive failed", "board:waive"),
      };
    }
  },
  { minRole: "admin" },
);
export const closeBoardRequest = withActionAuthAndOrg<
  Record<string, unknown>,
  { requestStatus: BoardItemRequestStatus }
>(
  async (
    context: OrgActionContext,
    params: Record<string, unknown>,
  ): Promise<ActionOutcome<{ requestStatus: BoardItemRequestStatus }>> => {
    const parsed = parseParams(closeBoardRequestSchema, params);
    if (!parsed.ok) return parsed.result;

    const { itemId, dataRoomId } = parsed.data;
    const organizationId = context.organization.id;

    const guard = await guardTaskMutation(
      dataRoomId,
      organizationId,
      roomActor(context),
    );
    if (!guard.ok) return guard.result;

    try {
      const { closeRequest } =
        await import("@/features/datarooms/server/requests/submissions");
      const result = await db.transaction(async (tx) => {
        const r = await closeRequest({
          itemId,
          dataRoomId,
          organizationId,
          tx,
        });
        await emitWebhook({
          tx,
          organizationId,
          operation: { object: "dataroom", action: "task_closed" },
          record: {
            organization_id: organizationId,
            dataroom: { id: dataRoomId },
            item: { id: itemId },
            reviewer: { id: context.user.id },
          },
          userId: context.user.id,
        });
        return r;
      });
      auditTaskSubmissionClosed({
        ...memberTaskContext(context.user, organizationId, dataRoomId),
        taskId: itemId,
        submissionIds: result.supersededSubmissionIds,
      });
      return { success: true, data: result };
    } catch (error) {
      return {
        success: false,
        error: publicErrorMessage(error, "Close failed", "board:close"),
      };
    }
  },
  { minRole: "admin" },
);
