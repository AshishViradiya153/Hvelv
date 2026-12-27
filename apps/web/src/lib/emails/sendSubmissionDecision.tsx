import "server-only";

import { db } from "@hvelv/db";
import { notifyMsgs } from "@hvelv/emails/lib/notifyMessages";
import SubmissionDecision from "@hvelv/emails/lib/submissionDecisionEmail";

import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { sendLocalizedEmail } from "@/lib/emails/sendLocalized";

/** Transactional only: no account to unsubscribe, keyed to prevent dupes. */
export async function sendSubmissionDecisionEmail({
  submissionId,
  decision,
}: {
  submissionId: string;
  decision: "approve" | "reject";
}): Promise<void> {
  const submission = await db.query.dataRoomBoardItemSubmission.findFirst({
    columns: { id: true, viewerId: true },
    where: { id: submissionId },
    with: {
      Viewer: { columns: { email: true } },
      dataRoomBoardItem: { columns: { title: true } },
      dataRoom: {
        columns: { name: true },
        with: { Organization: { columns: { name: true } } },
      },
    },
  });

  if (!submission) return;
  const to = submission.Viewer.email.trim();
  if (!to) return;

  const approved = decision === "approve";

  await sendLocalizedEmail({
    idempotencyKey: emailKey(
      "submission-decision",
      submission.id,
      decision,
      hashEmailAnchor(to),
    ),
    fromLocalPart: "no-reply",
    to,
    subject: approved
      ? notifyMsgs.subjectSubmissionApproved
      : notifyMsgs.subjectSubmissionRejected,
    render: ({ i18n }) =>
      SubmissionDecision({
        i18n,
        approved,
        requestTitle:
          submission.dataRoomBoardItem.title.trim() ||
          i18n._(notifyMsgs.fallbackRequest),
        dataroomName:
          submission.dataRoom.name.trim() ||
          i18n._(notifyMsgs.fallbackDataroom),
        organizationName:
          submission.dataRoom.Organization.name.trim() ||
          i18n._(notifyMsgs.fallbackOrganization),
      }),
  });
}
