import "server-only";

import { db } from "@hvelv/db";
import { notifyMsgs } from "@hvelv/emails/lib/notifyMessages";
import AnsweredQuestionNotice from "@hvelv/emails/templates/questionAnswered";

import { buildViewerLinkUrl } from "@/features/links/shared/viewerUrl";
import { decText } from "@/lib/crypto/encrypt";
import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { sendLocalizedEmail } from "@/lib/emails/sendLocalized";
import { getAppUrl } from "@/lib/env/envAccessors";

interface QuestionAnsweredMail {
  questionId: string;
  answer: string;
}

export async function sendQuestionAnsweredEmail(
  params: QuestionAnsweredMail,
): Promise<void> {
  const { questionId, answer } = params;

  try {
    const question = await db.query.dataRoomQuestion.findFirst({
      columns: {
        question: true,
        viewerId: true,
        linkId: true,
      },
      where: { id: questionId },
      with: {
        Viewer: {
          columns: { email: true },
        },
        dataRoom: {
          columns: { name: true, organizationId: true },
          with: {
            Organization: {
              columns: { name: true, slug: true },
            },
          },
        },
      },
    });

    if (!question?.viewerId || !question.Viewer) {
      console.warn(
        `⚠️ Skipping email: Question ${questionId} not asked by a viewer.`,
      );
      return;
    }

    const viewerEmail = question.Viewer.email;
    if (!viewerEmail) {
      console.warn(
        `⚠️ Skipping email: Viewer ${question.viewerId} has no email.`,
      );
      return;
    }

    if (!question.linkId) {
      console.error(
        `❌ Skipping email: Question ${questionId} has no linkId (required for viewer questions).`,
      );
      return;
    }

    const link = await db.query.Link.findFirst({
      columns: {
        id: true,
        key: true,
        domainId: true,
      },
      where: { id: question.linkId },
      with: {
        Domain: {
          columns: {
            slug: true,
            archived: true,
            verified: true,
          },
        },
      },
    });

    if (!link) {
      console.warn(
        `⚠️ Skipping email: Link ${question.linkId} not found for question ${questionId}.`,
      );
      return;
    }
    if (
      link.domainId &&
      (!link.Domain || link.Domain.archived || !link.Domain.verified)
    ) {
      console.warn(
        `⚠️ Skipping email: Link ${question.linkId} is on an unavailable domain.`,
      );
      return;
    }

    const viewLink = buildViewerLinkUrl(
      {
        id: link.id,
        key: link.key,
        domainSlug: link.Domain?.slug ?? null,
      },
      getAppUrl(),
    );

    const questionText = decText(question.question).trim();
    const answerText = decText(answer).trim();

    if (!questionText || !answerText || !viewLink) {
      console.error(`❌ Missing required data for email notification:`, {
        hasQuestion: !!questionText,
        hasAnswer: !!answerText,
        hasViewLink: !!viewLink,
      });
      return;
    }

    await sendLocalizedEmail({
      idempotencyKey: emailKey(
        "question-answered",
        questionId,
        hashEmailAnchor(answerText),
      ),
      fromLocalPart: "no-reply",
      to: viewerEmail,
      // No List-Unsubscribe: the recipient is an external viewer with
      // no account — the member preferences page is a dead end for them.
      // This is a transactional reply to their own question.
      subject: notifyMsgs.subjectQaAnswered,
      render: ({ i18n }) =>
        AnsweredQuestionNotice({
          i18n,
          question: questionText,
          answer: answerText,
          dataroomName:
            question.dataRoom.name.trim() ||
            i18n._(notifyMsgs.fallbackDataroom),
          organizationName:
            question.dataRoom.Organization.name.trim() ||
            i18n._(notifyMsgs.fallbackOrganization),
          viewLink,
        }),
    });
    console.warn(
      `✅ Question answered notification sent for question ${questionId}`,
    );
  } catch (error) {
    console.error(`❌ Failed to send question answered notification:`, error);
  }
}
