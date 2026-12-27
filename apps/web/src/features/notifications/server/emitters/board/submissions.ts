import "server-only";

import { db } from "@hvelv/db";

import {
  notifyRoomTopic,
  roomRef,
  roomScope,
  roomTopicAudience,
} from "@/features/notifications/server/emitters/scope";
import { plain } from "@/features/notifications/server/emitters/text";
import { encodeBody } from "@/features/notifications/shared/bodies";
import { resolveViewActor } from "@/lib/emails/notifyRecipients";

async function submissionContext(submissionId: string) {
  const submission = await db.query.dataRoomBoardItemSubmission.findFirst({
    columns: { id: true, itemId: true, dataRoomId: true, viewerId: true },
    where: { id: submissionId },
    with: {
      dataRoomBoardItem: {
        columns: { title: true },
        with: {
          dataRoomBoardItemAssignees: { columns: { userId: true } },
        },
      },
      dataRoom: {
        columns: { name: true, organizationId: true, ownerId: true },
        with: { Organization: { columns: { slug: true } } },
      },
    },
  });
  if (!submission?.dataRoom) return null;
  return {
    submission,
    scope: roomScope(submission.dataRoom, submission.dataRoomId),
  };
}

export async function notifySubmissionReceived(
  submissionId: string,
): Promise<void> {
  const ctx = await submissionContext(submissionId);
  if (!ctx) return;

  const viewer = await db.query.Viewer.findFirst({
    columns: { email: true },
    where: { id: ctx.submission.viewerId },
  });
  const actorUserId = await resolveViewActor(db, {
    organizationId: ctx.scope.organizationId,
    viewerEmail: viewer?.email,
  });

  await notifyRoomTopic({
    scope: ctx.scope,
    kind: "SUBMISSION_RECEIVED",
    trace: { prefix: "submission", id: ctx.submission.itemId },
    body: encodeBody("submissionReceived", {
      room: roomRef(ctx.scope),
      title: plain(ctx.submission.dataRoomBoardItem.title),
    }),
    actorUserId,
    userIds: await roomTopicAudience(ctx.scope.organizationId, [
      ctx.submission.dataRoom.ownerId,
      ...ctx.submission.dataRoomBoardItem.dataRoomBoardItemAssignees.map(
        (a) => a.userId,
      ),
    ]),
    dedupeKey: `submission:received:${ctx.submission.id}`,
  });
}

export async function notifySubmissionReviewed(
  submissionId: string,
  decision: "approve" | "reject",
  reviewerUserId?: string | null,
): Promise<void> {
  const ctx = await submissionContext(submissionId);
  if (!ctx) return;

  const approved = decision === "approve";
  // Internal: in-app row. External: decision email below.
  const submitter = await db.query.Viewer.findFirst({
    columns: { email: true },
    where: { id: ctx.submission.viewerId },
  });
  const submitterUserId = await resolveViewActor(db, {
    organizationId: ctx.scope.organizationId,
    viewerEmail: submitter?.email,
  });
  if (!submitterUserId) {
    const { sendSubmissionDecisionEmail } =
      await import("@/lib/emails/sendSubmissionDecision");
    await sendSubmissionDecisionEmail({ submissionId, decision });
  }
  await notifyRoomTopic({
    scope: ctx.scope,
    kind: approved ? "SUBMISSION_APPROVED" : "SUBMISSION_REJECTED",
    trace: { prefix: "submission", id: ctx.submission.itemId },
    body: encodeBody(approved ? "submissionApproved" : "submissionRejected", {
      room: roomRef(ctx.scope),
      title: plain(ctx.submission.dataRoomBoardItem.title),
    }),
    actorUserId: reviewerUserId,
    userIds: submitterUserId ? [submitterUserId] : [],
    dedupeKey: `submission:${approved ? "approved" : "rejected"}:${ctx.submission.id}`,
  });
}
