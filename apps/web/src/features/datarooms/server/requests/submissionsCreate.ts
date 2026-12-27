import "server-only";

import { and, db, desc, eq, inArray, isNull, ne, type DbOrTx } from "@hvelv/db";
import {
  dataRoom,
  dataRoomBoardItem,
  dataRoomBoardItemSubmission,
} from "@hvelv/db/schema";

import {
  afterViewerUpload,
  canViewerAct,
  canViewerUpload,
  effectiveRequestStatus,
  sectionOnLink,
  viewerUploadLocked,
  type RequestStatus,
} from "@/features/datarooms/schemas/requests";
import { linkSectionIds } from "@/features/datarooms/server/requests/linkSections";
import { ApiError } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";
import { emitWebhook } from "@/lib/webhooks/emit";

import { supersedeOpen } from "./submissionsShared";

export async function createSubmission(input: {
  itemId: string;
  dataRoomId: string;
  documentId: string;
  linkId: string;
  viewerId: string;
  tx?: DbOrTx | undefined;
}): Promise<{
  submissionId: string;
  requestStatus: RequestStatus;
  reused: boolean;
}> {
  const run = async (tx: DbOrTx) => {
    const locked = await tx
      .select({
        id: dataRoomBoardItem.id,
        organizationId: dataRoom.organizationId,
        sectionId: dataRoomBoardItem.sectionId,
        requestStatus: dataRoomBoardItem.requestStatus,
        dueAt: dataRoomBoardItem.dueAt,
        archivedAt: dataRoomBoardItem.archivedAt,
      })
      .from(dataRoomBoardItem)
      .innerJoin(dataRoom, eq(dataRoomBoardItem.dataRoomId, dataRoom.id))
      .where(
        and(
          eq(dataRoomBoardItem.id, input.itemId),
          eq(dataRoomBoardItem.dataRoomId, input.dataRoomId),
          isNull(dataRoomBoardItem.archivedAt),
          // Same predicates as the finalize pre-check (loadLinkBoardItem):
          // subtasks and cancelled items never accept viewer submissions.
          isNull(dataRoomBoardItem.parentItemId),
          ne(dataRoomBoardItem.status, "CANCELLED"),
        ),
      )
      .for("update");

    const item = locked[0];
    if (!item) {
      throw new ApiError({
        code: "not_found",
        message: "Request item not found",
      });
    }

    const attached = await linkSectionIds(input.linkId, tx);
    if (!sectionOnLink(item.sectionId, attached)) {
      throw new ApiError({
        code: "not_found",
        message: "This request is not available on this link",
      });
    }

    const documentSubmissions = await tx
      .select({
        id: dataRoomBoardItemSubmission.id,
        itemId: dataRoomBoardItemSubmission.itemId,
        dataRoomId: dataRoomBoardItemSubmission.dataRoomId,
        linkId: dataRoomBoardItemSubmission.linkId,
        viewerId: dataRoomBoardItemSubmission.viewerId,
        status: dataRoomBoardItemSubmission.status,
      })
      .from(dataRoomBoardItemSubmission)
      .where(eq(dataRoomBoardItemSubmission.documentId, input.documentId))
      .for("update");
    const bound = documentSubmissions[0];
    if (bound) {
      if (
        bound.itemId !== input.itemId ||
        bound.dataRoomId !== input.dataRoomId ||
        bound.linkId !== input.linkId ||
        bound.viewerId !== input.viewerId
      ) {
        throw new ApiError({
          code: "conflict",
          message: "This document is already bound to another request.",
        });
      }
      // Idempotent replay only for a live bound submission; a superseded
      // or rejected binding must not report success for stale state.
      if (bound.status !== "PENDING_REVIEW" && bound.status !== "APPROVED") {
        throw new ApiError({
          code: "conflict",
          message: "This document is already bound to another request.",
        });
      }
      return {
        submissionId: bound.id,
        requestStatus: effectiveRequestStatus(item.requestStatus),
        reused: true,
      };
    }

    const current = effectiveRequestStatus(item.requestStatus);

    const existing = await tx
      .select({
        id: dataRoomBoardItemSubmission.id,
        status: dataRoomBoardItemSubmission.status,
      })
      .from(dataRoomBoardItemSubmission)
      .where(
        and(
          eq(dataRoomBoardItemSubmission.itemId, input.itemId),
          eq(dataRoomBoardItemSubmission.viewerId, input.viewerId),
          eq(dataRoomBoardItemSubmission.linkId, input.linkId),
          inArray(dataRoomBoardItemSubmission.status, [
            "PENDING_REVIEW",
            "APPROVED",
            "REJECTED",
          ]),
        ),
      )
      .for("update");

    const latestLocked = existing.find((row) => viewerUploadLocked(row.status));
    const act = canViewerUpload({
      requestStatus: current,
      dueAt: item.dueAt,
      latestSubmissionStatus:
        latestLocked?.status ??
        existing.find((row) => row.status === "REJECTED")?.status ??
        null,
    });
    if (!act.ok) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: act.message,
      });
    }

    const rejected = existing.filter((row) => row.status === "REJECTED");

    const [created] = await tx
      .insert(dataRoomBoardItemSubmission)
      .values({
        itemId: input.itemId,
        dataRoomId: input.dataRoomId,
        documentId: input.documentId,
        linkId: input.linkId,
        viewerId: input.viewerId,
        status: "PENDING_REVIEW",
      })
      .returning({ id: dataRoomBoardItemSubmission.id });

    if (!created) {
      throw new ApiError({
        code: "internal_server_error",
        message: "Failed to create submission",
      });
    }

    if (rejected.length > 0) {
      await tx
        .update(dataRoomBoardItemSubmission)
        .set({
          status: "SUPERSEDED",
          supersededBySubmissionId: created.id,
        })
        .where(
          and(
            inArray(
              dataRoomBoardItemSubmission.id,
              rejected.map((p) => p.id),
            ),
          ),
        );
    }

    const nextStatus = afterViewerUpload(current);
    await tx
      .update(dataRoomBoardItem)
      .set({
        requestStatus: nextStatus,
        status: "IN_PROGRESS",
        completedAt: null,
      })
      .where(eq(dataRoomBoardItem.id, input.itemId));

    await emitWebhook({
      tx,
      organizationId: item.organizationId,
      operation: { object: "dataroom", action: "task_submitted" },
      record: {
        organization_id: item.organizationId,
        dataroom: { id: input.dataRoomId },
        item: { id: input.itemId },
        submission: { id: created.id },
        document: { id: input.documentId },
        viewer: { id: input.viewerId },
      },
    });

    return {
      submissionId: created.id,
      requestStatus: nextStatus,
      reused: false,
    };
  };
  return input.tx ? run(input.tx) : db.transaction(run);
}

/** Re-open review after replace/version (same documentId). */
export async function reopenSubmission(input: {
  documentId: string;
  dataRoomId: string;
  viewerId: string;
  tx?: DbOrTx | undefined;
}): Promise<
  | {
      ok: true;
      requestStatus: RequestStatus;
      requestTitle: string;
      submissionId: string;
      itemId: string;
    }
  | { ok: true; skipped: true }
  | { ok: false; message: string }
> {
  const run = async (tx: DbOrTx) => {
    // Peek first to keep lock order item -> submission.
    const peek = await tx
      .select({
        id: dataRoomBoardItemSubmission.id,
        itemId: dataRoomBoardItemSubmission.itemId,
        status: dataRoomBoardItemSubmission.status,
        viewerId: dataRoomBoardItemSubmission.viewerId,
        linkId: dataRoomBoardItemSubmission.linkId,
      })
      .from(dataRoomBoardItemSubmission)
      .innerJoin(
        dataRoomBoardItem,
        eq(dataRoomBoardItem.id, dataRoomBoardItemSubmission.itemId),
      )
      .where(
        andAll(
          eq(dataRoomBoardItemSubmission.documentId, input.documentId),
          eq(dataRoomBoardItem.dataRoomId, input.dataRoomId),
        ),
      )
      .orderBy(
        desc(dataRoomBoardItemSubmission.createdAt),
        desc(dataRoomBoardItemSubmission.id),
      )
      .limit(1)
      .then((rows) => rows[0] ?? null);

    if (!peek) {
      return { ok: true as const, skipped: true as const };
    }
    if (peek.viewerId !== input.viewerId) {
      return {
        ok: false as const,
        message: "Not allowed to update this submission.",
      };
    }
    if (peek.status === "SUPERSEDED") {
      return { ok: true as const, skipped: true as const };
    }

    if (peek.status !== "REJECTED") {
      return {
        ok: false as const,
        message:
          peek.status === "APPROVED"
            ? "This file was already approved."
            : "Your file is awaiting review.",
      };
    }

    const itemRows = await tx
      .select({
        id: dataRoomBoardItem.id,
        title: dataRoomBoardItem.title,
        sectionId: dataRoomBoardItem.sectionId,
        requestStatus: dataRoomBoardItem.requestStatus,
        dueAt: dataRoomBoardItem.dueAt,
      })
      .from(dataRoomBoardItem)
      .where(
        and(
          eq(dataRoomBoardItem.id, peek.itemId),
          eq(dataRoomBoardItem.dataRoomId, input.dataRoomId),
          // An archived or cancelled task takes no new uploads.
          isNull(dataRoomBoardItem.archivedAt),
          ne(dataRoomBoardItem.status, "CANCELLED"),
        ),
      )
      .for("update");
    const item = itemRows[0];
    if (!item) {
      return { ok: false as const, message: "Request item not found." };
    }

    const lockedRows = await tx
      .select({
        id: dataRoomBoardItemSubmission.id,
        status: dataRoomBoardItemSubmission.status,
      })
      .from(dataRoomBoardItemSubmission)
      .where(eq(dataRoomBoardItemSubmission.id, peek.id))
      .for("update");
    const locked = lockedRows[0];
    if (!locked) {
      return { ok: true as const, skipped: true as const };
    }
    // Re-read under the lock: a concurrent review may have changed the row
    // since the pre-lock peek.
    if (locked.status !== "REJECTED") {
      return {
        ok: false as const,
        message:
          locked.status === "APPROVED"
            ? "This file was already approved."
            : "Your file is awaiting review.",
      };
    }
    const submission = peek;

    // Revalidate against the link's CURRENT sections (same as create):
    // a section detached after rejection cannot be reopened by the viewer.
    const attached = await linkSectionIds(submission.linkId, tx);
    if (!sectionOnLink(item.sectionId, attached)) {
      return {
        ok: false as const,
        message: "This request is not available on this link",
      };
    }

    const current = effectiveRequestStatus(item.requestStatus);
    const act = canViewerAct({
      requestStatus: current,
      dueAt: item.dueAt,
    });
    if (!act.ok) {
      return { ok: false as const, message: act.message };
    }

    await tx
      .update(dataRoomBoardItemSubmission)
      .set({
        status: "PENDING_REVIEW",
        rejectionReason: null,
        reviewedByUserId: null,
        reviewedAt: null,
        supersededBySubmissionId: null,
      })
      .where(eq(dataRoomBoardItemSubmission.id, submission.id));

    await supersedeOpen(
      tx,
      item.id,
      {
        kind: "viewerLink",
        viewerId: submission.viewerId,
        linkId: submission.linkId,
      },
      submission.id,
      submission.id,
    );

    const nextStatus = afterViewerUpload(current);
    await tx
      .update(dataRoomBoardItem)
      .set({
        requestStatus: nextStatus,
        status: "IN_PROGRESS",
        completedAt: null,
      })
      .where(eq(dataRoomBoardItem.id, item.id));

    return {
      ok: true as const,
      requestStatus: nextStatus,
      requestTitle: item.title,
      submissionId: peek.id,
      itemId: peek.itemId,
    };
  };
  return input.tx ? run(input.tx) : db.transaction(run);
}
