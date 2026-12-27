import "server-only";

import type { AuditAction } from "@/features/analytics/shared/audit/auditLogTypes.ts";
import {
  userActor,
  viewerAuditActor,
  type AuditUser,
} from "@/lib/audit/auditActor";
import { emitAudit } from "@/lib/audit/emitAudit";
import type {
  AuditLogTarget,
  RecordAuditLogOptions,
} from "@/lib/tinybird/recordAuditLog";

const QUESTION_PREVIEW_MAX = 80;

function questionPreview(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= QUESTION_PREVIEW_MAX) return trimmed;
  return `${trimmed.slice(0, QUESTION_PREVIEW_MAX - 1)}…`;
}

function questionTargets(question: {
  id: string;
  text: string;
}): AuditLogTarget[] {
  return [
    {
      type: "question",
      id: question.id,
      metadata: { name: questionPreview(question.text) },
    },
  ];
}

const QA_ACT = {
  asked: "DATAROOM_QUESTION_ASKED",
  answered: "DATAROOM_QUESTION_ANSWERED",
  updated: "DATAROOM_QUESTION_UPDATED",
  deleted: "DATAROOM_QUESTION_DELETED",
  answerUpdated: "DATAROOM_ANSWER_UPDATED",
  answerDeleted: "DATAROOM_ANSWER_DELETED",
} as const satisfies Record<string, AuditAction>;

type QaAdminAction =
  | typeof QA_ACT.answered
  | typeof QA_ACT.updated
  | typeof QA_ACT.deleted
  | typeof QA_ACT.answerUpdated
  | typeof QA_ACT.answerDeleted;

function auditQaAdmin(
  action: QaAdminAction,
  params: {
    organizationId: string;
    dataRoomId: string;
    user: AuditUser;
    question: { id: string; text: string };
    metadata?: Record<string, unknown> | undefined;
  },
): void {
  void emitAudit(
    {
      organizationId: params.organizationId,
      dataroomId: params.dataRoomId,
      action,
      actor: userActor(params.user),
      targets: questionTargets(params.question),
      ...(params.metadata ? { metadata: params.metadata } : {}),
    },
    "Dataroom Q&A",
  );
}

export function auditQuestionAsked(params: {
  organizationId: string;
  dataRoomId: string;
  question: { id: string; text: string };
  actor:
    | { type: "USER"; user: AuditUser }
    | {
        type: "VIEWER";
        id: string;
        email?: string | null | undefined;
        name?: string | null | undefined;
      };
}): void {
  const actor: RecordAuditLogOptions["actor"] =
    params.actor.type === "USER"
      ? userActor(params.actor.user)
      : viewerAuditActor({
          id: params.actor.id,
          email: params.actor.email,
          name: params.actor.name,
        });

  void emitAudit(
    {
      organizationId: params.organizationId,
      dataroomId: params.dataRoomId,
      action: QA_ACT.asked,
      actor,
      targets: questionTargets(params.question),
    },
    "Dataroom Q&A",
  );
}

export function auditQuestionAnswered(
  params: Parameters<typeof auditQaAdmin>[1],
): void {
  auditQaAdmin(QA_ACT.answered, params);
}

export function auditAnswerUpdated(
  params: Parameters<typeof auditQaAdmin>[1],
): void {
  auditQaAdmin(QA_ACT.answerUpdated, params);
}

export function auditAnswerDeleted(
  params: Parameters<typeof auditQaAdmin>[1],
): void {
  auditQaAdmin(QA_ACT.answerDeleted, params);
}

export function auditQuestionUpdated(
  params: Parameters<typeof auditQaAdmin>[1],
): void {
  auditQaAdmin(QA_ACT.updated, params);
}

export function auditQuestionDeleted(
  params: Parameters<typeof auditQaAdmin>[1],
): void {
  auditQaAdmin(QA_ACT.deleted, params);
}
