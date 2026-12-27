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
import { decText } from "@/lib/crypto/encrypt";
import { resolveViewActor } from "@/lib/emails/notifyRecipients";

function snippet(text: string, max = 140): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return plain(clean.length > max ? `${clean.slice(0, max - 1)}…` : clean);
}

async function questionRoom(questionId: string) {
  const question = await db.query.dataRoomQuestion.findFirst({
    columns: {
      id: true,
      question: true,
      dataRoomId: true,
      assignedToId: true,
      userId: true,
      viewerId: true,
      updatedAt: true,
    },
    where: { id: questionId },
    with: {
      dataRoom: {
        columns: { name: true, organizationId: true, ownerId: true },
        with: { Organization: { columns: { slug: true } } },
      },
    },
  });
  if (!question?.dataRoom) return null;
  return { question, scope: roomScope(question.dataRoom, question.dataRoomId) };
}

export async function notifyQuestionAsked(questionId: string): Promise<void> {
  const ctx = await questionRoom(questionId);
  if (!ctx) return;

  // Never notify the asker about their own question (internal users ask
  // with userId; external viewers resolve through their recorded email).
  let actorUserId: string | null = ctx.question.userId ?? null;
  if (!actorUserId && ctx.question.viewerId) {
    const viewer = await db.query.Viewer.findFirst({
      columns: { email: true },
      where: { id: ctx.question.viewerId },
    });
    actorUserId = await resolveViewActor(db, {
      organizationId: ctx.scope.organizationId,
      viewerEmail: viewer?.email,
    });
  }

  await notifyRoomTopic({
    scope: ctx.scope,
    kind: "QUESTION_ASKED",
    trace: { prefix: "question", id: ctx.question.id },
    body: encodeBody("questionAsked", {
      room: roomRef(ctx.scope),
      text: snippet(decText(ctx.question.question)),
    }),
    actorUserId,
    // Targeted audience only: question text must not fan out org-wide.
    userIds: await roomTopicAudience(ctx.scope.organizationId, [
      ctx.question.dataRoom.ownerId,
      ctx.question.assignedToId,
    ]),
    dedupeKey: `question:asked:${ctx.question.id}`,
  });
}

export async function notifyQuestionAnswered(
  questionId: string,
  answerId: string,
  answer: string,
): Promise<void> {
  const [ctx, published] = await Promise.all([
    questionRoom(questionId),
    db.query.dataRoomAnswer.findFirst({
      columns: { id: true, questionId: true, userId: true },
      where: { id: answerId },
    }),
  ]);
  if (!ctx || !published || published.questionId !== questionId) return;

  await notifyRoomTopic({
    scope: ctx.scope,
    kind: "QUESTION_ANSWERED",
    trace: { prefix: "question", id: ctx.question.id },
    body: encodeBody("questionAnswered", {
      room: roomRef(ctx.scope),
      text: snippet(answer),
    }),
    actorUserId: published.userId,
    // The asker is the spec'd recipient (external askers are emailed
    // separately); never copy the whole team on an individual answer.
    userIds: ctx.question.userId ? [ctx.question.userId] : [],
    dedupeKey: `question:answered:${answerId}`,
  });
}

export async function notifyQuestionStatus(
  questionId: string,
  status: string,
  actorUserId?: string | null,
): Promise<void> {
  const ctx = await questionRoom(questionId);
  if (!ctx?.question.assignedToId) return;

  await notifyRoomTopic({
    scope: ctx.scope,
    kind: "QUESTION_STATUS",
    trace: { prefix: "question", id: ctx.question.id },
    body: encodeBody("questionStatus", {
      // Raw enum: localized at render (bodyMessages), never English prose.
      status,
      room: roomRef(ctx.scope),
      text: snippet(decText(ctx.question.question)),
    }),
    actorUserId,
    userIds: [ctx.question.assignedToId],
    dedupeKey: `question:status:${ctx.question.id}:${status}:${ctx.question.updatedAt.getTime()}`,
  });
}

export async function notifyQuestionAssigned(
  questionId: string,
  assigneeId: string,
  actorUserId?: string | null,
): Promise<void> {
  const ctx = await questionRoom(questionId);
  if (!ctx) return;

  await notifyRoomTopic({
    scope: ctx.scope,
    kind: "QUESTION_ASSIGNED",
    trace: { prefix: "question", id: ctx.question.id },
    body: encodeBody("questionAssigned", {
      room: roomRef(ctx.scope),
      text: snippet(decText(ctx.question.question)),
    }),
    actorUserId,
    userIds: [assigneeId],
    dedupeKey: `question:assigned:${ctx.question.id}:${assigneeId}:${ctx.question.updatedAt.getTime()}`,
  });
}
