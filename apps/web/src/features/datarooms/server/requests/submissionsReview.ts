import "server-only";

import { and, db, eq, type DbOrTx } from "@hvelv/db";
import {
  dataRoom,
  dataRoomBoardItem,
  dataRoomBoardItemSubmission,
} from "@hvelv/db/schema";

import {
  afterApproveSubmission,
  afterCloseRequest,
  afterRejectSubmission,
  afterStartReview,
  afterWaive,
  canFirmClose,
  canFirmReview,
  canFirmWaive,
  effectiveRequestStatus,
  type RequestStatus,
} from "@/features/datarooms/schemas/requests";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { ApiError } from "@/lib/api/errors";

import {
  countOpenSubs,
  lockEntry,
  supersedeOpen,
  type Submission,
} from "./submissionsShared";

export async function markUnderReview(input: {
  itemId: string;
  dataRoomId: string;
  organizationId: string;
}): Promise<{
  requestStatus: RequestStatus;
  changed: boolean;
  pendingSubmissionIds: string[];
} | null> {
  return db.transaction(async (tx) => {
    await lockWritableRoomTx(tx, input.dataRoomId, input.organizationId);
    const item = await lockEntry(tx, input);
    if (!item) return null;

    const pending = await tx
      .select({ id: dataRoomBoardItemSubmission.id })
      .from(dataRoomBoardItemSubmission)
      .where(
        and(
          eq(dataRoomBoardItemSubmission.itemId, input.itemId),
          eq(dataRoomBoardItemSubmission.status, "PENDING_REVIEW"),
        ),
      );
    const pendingSubmissionIds = pending.map((row) => row.id);

    const current = effectiveRequestStatus(item.requestStatus);
    const next = afterStartReview(current);
    if (next === current) {
      return { requestStatus: current, changed: false, pendingSubmissionIds };
    }

    await tx
      .update(dataRoomBoardItem)
      .set({ requestStatus: next })
      .where(eq(dataRoomBoardItem.id, item.id));

    return { requestStatus: next, changed: true, pendingSubmissionIds };
  });
}

export async function reviewSubmission(input: {
  submissionId: string;
  dataRoomId: string;
  organizationId: string;
  reviewerUserId: string;
  decision: "approve" | "reject";
  reason?: string | null | undefined;
  /** Caller tx: emit the webhook inside the same transaction. */
  tx?: DbOrTx | undefined;
}): Promise<{ itemId: string; requestStatus: RequestStatus }> {
  const run = async (tx: DbOrTx) => {
    await lockWritableRoomTx(tx, input.dataRoomId, input.organizationId);
    const peek = await tx
      .select({
        itemId: dataRoomBoardItemSubmission.itemId,
      })
      .from(dataRoomBoardItemSubmission)
      .where(
        and(
          eq(dataRoomBoardItemSubmission.id, input.submissionId),
          eq(dataRoomBoardItemSubmission.dataRoomId, input.dataRoomId),
        ),
      )
      .limit(1)
      .then((rows) => rows[0] ?? null);

    if (!peek) {
      throw new ApiError({
        code: "not_found",
        message: "Submission not found",
      });
    }

    const lockedItems = await tx
      .select({
        id: dataRoomBoardItem.id,
        requestStatus: dataRoomBoardItem.requestStatus,
        organizationId: dataRoom.organizationId,
        archivedAt: dataRoomBoardItem.archivedAt,
      })
      .from(dataRoomBoardItem)
      .innerJoin(dataRoom, eq(dataRoom.id, dataRoomBoardItem.dataRoomId))
      .where(
        and(
          eq(dataRoomBoardItem.id, peek.itemId),
          eq(dataRoomBoardItem.dataRoomId, input.dataRoomId),
        ),
      )
      .for("update");

    const item = lockedItems[0];
    if (!item || item.organizationId !== input.organizationId) {
      throw new ApiError({
        code: "not_found",
        message: "Submission not found",
      });
    }
    // Archived tasks are frozen, as on every other task transition.
    if (item.archivedAt) {
      throw new ApiError({
        code: "conflict",
        message: "Task is archived. Restore it to make changes.",
      });
    }

    const lockedSubmissions = await tx
      .select({
        id: dataRoomBoardItemSubmission.id,
        itemId: dataRoomBoardItemSubmission.itemId,
        status: dataRoomBoardItemSubmission.status,
        viewerId: dataRoomBoardItemSubmission.viewerId,
        linkId: dataRoomBoardItemSubmission.linkId,
        documentId: dataRoomBoardItemSubmission.documentId,
      })
      .from(dataRoomBoardItemSubmission)
      .where(
        and(
          eq(dataRoomBoardItemSubmission.id, input.submissionId),
          eq(dataRoomBoardItemSubmission.dataRoomId, input.dataRoomId),
        ),
      )
      .for("update");

    const submission = lockedSubmissions[0];
    if (!submission) {
      throw new ApiError({
        code: "not_found",
        message: "Submission not found",
      });
    }
    if (submission.status !== "PENDING_REVIEW") {
      throw new ApiError({
        code: "conflict",
        message: "Submission is not awaiting review",
      });
    }

    let current = effectiveRequestStatus(item.requestStatus);
    if (!canFirmReview(current)) {
      throw new ApiError({
        code: "conflict",
        message: "Request cannot be reviewed in its current state",
      });
    }

    const reviewing = afterStartReview(current);
    if (reviewing !== current) {
      await tx
        .update(dataRoomBoardItem)
        .set({ requestStatus: reviewing })
        .where(eq(dataRoomBoardItem.id, submission.itemId));
      current = reviewing;
    }

    if (input.decision === "approve") {
      const approved = await tx
        .update(dataRoomBoardItemSubmission)
        .set({
          status: "APPROVED",
          reviewedByUserId: input.reviewerUserId,
          reviewedAt: new Date(),
          rejectionReason: null,
        })
        .where(
          and(
            eq(dataRoomBoardItemSubmission.id, input.submissionId),
            eq(dataRoomBoardItemSubmission.status, "PENDING_REVIEW"),
          ),
        )
        .returning({ id: dataRoomBoardItemSubmission.id });

      if (!approved[0]) {
        throw new ApiError({
          code: "conflict",
          message: "Submission is not awaiting review",
        });
      }

      // Approval publishes the file to room links; their own policies decide.
      const { publishPendingUpload } =
        await import("@/features/sharing/server");
      await publishPendingUpload(tx, {
        dataRoomId: input.dataRoomId,
        documentId: submission.documentId,
      });

      await supersedeOpen(
        tx,
        submission.itemId,
        {
          kind: "viewerLink",
          viewerId: submission.viewerId,
          linkId: submission.linkId,
        },
        input.submissionId,
        input.submissionId,
      );

      const remaining = await countOpenSubs(
        tx,
        submission.itemId,
        input.submissionId,
      );
      const next = afterApproveSubmission(current, remaining);
      if (next !== current) {
        await tx
          .update(dataRoomBoardItem)
          .set({
            requestStatus: next,
            ...(next === "APPROVED"
              ? { status: "COMPLETE" as const, completedAt: new Date() }
              : {}),
          })
          .where(eq(dataRoomBoardItem.id, submission.itemId));
      }

      return { itemId: submission.itemId, requestStatus: next };
    }

    const reason = input.reason?.trim() || null;
    if (!reason) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: "Rejection reason is required",
      });
    }

    const rejected = await tx
      .update(dataRoomBoardItemSubmission)
      .set({
        status: "REJECTED",
        reviewedByUserId: input.reviewerUserId,
        reviewedAt: new Date(),
        rejectionReason: reason,
      })
      .where(
        and(
          eq(dataRoomBoardItemSubmission.id, input.submissionId),
          eq(dataRoomBoardItemSubmission.status, "PENDING_REVIEW"),
        ),
      )
      .returning({ id: dataRoomBoardItemSubmission.id });

    if (!rejected[0]) {
      throw new ApiError({
        code: "conflict",
        message: "Submission is not awaiting review",
      });
    }

    const remaining = await countOpenSubs(
      tx,
      submission.itemId,
      input.submissionId,
    );
    const next = afterRejectSubmission(current, remaining);
    if (next !== current) {
      await tx
        .update(dataRoomBoardItem)
        .set({ requestStatus: next })
        .where(eq(dataRoomBoardItem.id, submission.itemId));
    }

    return { itemId: submission.itemId, requestStatus: next };
  };
  return input.tx ? run(input.tx) : db.transaction(run);
}

export async function closeRequest(input: {
  itemId: string;
  dataRoomId: string;
  organizationId: string;
  tx?: DbOrTx | undefined;
}): Promise<{
  requestStatus: RequestStatus;
  supersededSubmissionIds: string[];
}> {
  const run = async (tx: DbOrTx) => {
    await lockWritableRoomTx(tx, input.dataRoomId, input.organizationId);
    const item = await lockEntry(tx, input);
    if (!item) {
      throw new ApiError({
        code: "not_found",
        message: "Request item not found",
      });
    }

    const current = effectiveRequestStatus(item.requestStatus);
    if (!canFirmClose(current)) {
      throw new ApiError({
        code: "conflict",
        message: "Request cannot be closed in its current state",
      });
    }

    const supersededSubmissionIds = await supersedeOpen(tx, input.itemId, {
      kind: "all",
    });

    const next = afterCloseRequest();
    await tx
      .update(dataRoomBoardItem)
      .set({
        requestStatus: next,
        status: "COMPLETE",
        completedAt: new Date(),
      })
      .where(eq(dataRoomBoardItem.id, input.itemId));

    return { requestStatus: next, supersededSubmissionIds };
  };
  return input.tx ? run(input.tx) : db.transaction(run);
}

export async function waiveRequest(input: {
  itemId: string;
  dataRoomId: string;
  organizationId: string;
  tx?: DbOrTx | undefined;
}): Promise<{
  requestStatus: RequestStatus;
  supersededSubmissionIds: string[];
}> {
  const run = async (tx: DbOrTx) => {
    await lockWritableRoomTx(tx, input.dataRoomId, input.organizationId);
    const item = await lockEntry(tx, input);
    if (!item) {
      throw new ApiError({
        code: "not_found",
        message: "Request item not found",
      });
    }

    const current = effectiveRequestStatus(item.requestStatus);
    if (!canFirmWaive(current)) {
      throw new ApiError({
        code: "conflict",
        message: "Request cannot be waived in its current state",
      });
    }

    const supersededSubmissionIds = await supersedeOpen(tx, input.itemId, {
      kind: "all",
    });

    const next = afterWaive();
    await tx
      .update(dataRoomBoardItem)
      .set({
        requestStatus: next,
        status: "CANCELLED",
        completedAt: new Date(),
      })
      .where(eq(dataRoomBoardItem.id, input.itemId));

    return { requestStatus: next, supersededSubmissionIds };
  };
  return input.tx ? run(input.tx) : db.transaction(run);
}

export async function submissionForDocument(
  documentId: string,
): Promise<Submission | null> {
  const row = await db.query.dataRoomBoardItemSubmission.findFirst({
    columns: {
      id: true,
      itemId: true,
      documentId: true,
      status: true,
    },
    where: { documentId },
    orderBy: (t, { desc }) => [desc(t.createdAt)],
  });
  return row ?? null;
}
