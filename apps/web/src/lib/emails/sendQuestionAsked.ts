import "server-only";

import { db } from "@hvelv/db";
import { notifyMsgs } from "@hvelv/emails/lib/notifyMessages";
import NewQuestionNotice from "@hvelv/emails/templates/newQuestionAsked";

import {
  resolveRoomAudienceScope,
  visibleRoomRecipientIds,
} from "@/features/notifications/server/audience";
import {
  emailRecipients,
  resolveAdminIds,
} from "@/features/notifications/server/resolve";
import { decText } from "@/lib/crypto/encrypt";
import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { notificationPreferencesUrl } from "@/lib/emails/notifyLink";
import { resolveViewActor } from "@/lib/emails/notifyRecipients";
import { sendLocalizedEach } from "@/lib/emails/sendLocalized";
import { applyViewVelocityCap } from "@/lib/emails/velocityCap";
import { getAppUrl } from "@/lib/env/envAccessors";
import { roomPageUrl } from "@/lib/utils/routes/dataroomRoutes";

export async function sendQuestionAskedEmail(
  questionId: string,
): Promise<void> {
  const question = await db.query.dataRoomQuestion.findFirst({
    columns: {
      question: true,
      dataRoomId: true,
      viewerId: true,
      userId: true,
      assignedToId: true,
    },
    where: { id: questionId },
    with: {
      dataRoom: {
        columns: {
          name: true,
          organizationId: true,
          ownerId: true,
        },
        with: {
          Organization: {
            columns: { slug: true, name: true },
          },
        },
      },
      Viewer: {
        columns: { email: true },
      },
    },
  });

  if (!question?.dataRoom.Organization) {
    return;
  }

  // Internal asks carry userId instead of a viewer row: resolve the
  // asker's email either way so member questions email the team too.
  const askerUser =
    !question.Viewer && question.userId
      ? await db.query.User.findFirst({
          columns: { email: true },
          where: { id: question.userId },
        })
      : null;
  const viewerEmail = question.Viewer?.email ?? askerUser?.email;
  if (!viewerEmail) {
    return;
  }

  const { dataRoomId, dataRoom } = question;
  const organizationSlug = question.dataRoom.Organization.slug;
  const questionText = decText(question.question).trim();

  const baseUrl = getAppUrl();
  const qaPageLink = `${baseUrl}${roomPageUrl(organizationSlug, dataRoomId, "qa")}`;

  const actorUserId =
    question.userId ??
    (await resolveViewActor(db, {
      organizationId: question.dataRoom.organizationId,
      viewerEmail,
    }));
  // Targeted audience only (collaborators + owner + assignee): the full
  // question text must not fan out to every org member.
  const audienceIds = [
    ...new Set([
      ...(await resolveAdminIds(db, question.dataRoom.organizationId)),
      question.dataRoom.ownerId,
      question.assignedToId,
    ]),
  ].filter((id): id is string => !!id && id !== actorUserId);
  // Mirror in-app room filters through the shared audience helper, then map
  // userIds to real addresses (emailRecipients returns ids; Resend would
  // reject those as `to`).
  const roomScope = await resolveRoomAudienceScope(db, {
    organizationId: question.dataRoom.organizationId,
    dataRoomId,
    userIds: audienceIds,
  });
  const allowedIds = await emailRecipients(db, {
    organizationId: question.dataRoom.organizationId,
    kind: "QUESTION_ASKED",
    userIds: visibleRoomRecipientIds(audienceIds, roomScope),
  });
  const allowedUsers =
    allowedIds.length > 0
      ? await db.query.User.findMany({
          columns: { id: true, email: true },
          where: { id: { in: allowedIds } },
        })
      : [];
  const emailById = new Map(allowedUsers.map((u) => [u.id, u.email]));
  const recipientEmails = allowedIds
    .map((id) => emailById.get(id))
    .filter((email): email is string => !!email);
  if (recipientEmails.length === 0) {
    return;
  }

  // One viewer can ask many questions per minute; cap the fan-out per
  // room/recipient like view emails instead of unbounded mail volume.
  const cappedRecipients = await applyViewVelocityCap({
    linkId: dataRoomId,
    messageKey: `question:${questionId}`,
    recipientEmails,
  });
  if (!cappedRecipients) return;

  if (process.env.NODE_ENV !== "production") {
    console.warn("📧 [DEV] Would send new question asked notification to:", {
      count: cappedRecipients.length,
      dataroomName: dataRoom.name,
      questionId,
    });
    return;
  }

  try {
    await sendLocalizedEach(cappedRecipients, {
      organizationId: question.dataRoom.organizationId,
      listUnsubscribe: notificationPreferencesUrl(
        question.dataRoom.organizationId,
        organizationSlug,
      ),
      idempotencyKeyFor: (to) =>
        emailKey("question-asked", questionId, hashEmailAnchor(to)),
      fromLocalPart: "notifications",
      subject: notifyMsgs.subjectQaNew,
      render: ({ i18n }) =>
        NewQuestionNotice({
          i18n,
          question: questionText || i18n._(notifyMsgs.fallbackQuestion),
          viewerEmail,
          dataroomName:
            dataRoom.name.trim() || i18n._(notifyMsgs.fallbackDataroom),
          organizationName:
            question.dataRoom.Organization.name.trim() ||
            i18n._(notifyMsgs.fallbackOrganization),
          qaPageLink,
          manageUrl: notificationPreferencesUrl(
            question.dataRoom.organizationId,
            organizationSlug,
          ),
        }),
    });
    console.warn(
      `✅ New question asked notification sent to ${recipientEmails.length} recipient(s) for question ${questionId}`,
    );
  } catch (error) {
    console.error("❌ Failed to send new question asked notification:", error);
    throw error;
  }
}
