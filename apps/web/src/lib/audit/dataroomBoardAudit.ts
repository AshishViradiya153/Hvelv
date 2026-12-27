import "server-only";

import type { AuditAction } from "@/features/analytics/shared/audit/auditLogTypes.ts";
import { ANONYMOUS_VIEWER_LABEL } from "@/features/analytics/shared/viewers/viewerFilterParams.ts";
import { userActor, type AuditUser } from "@/lib/audit/auditActor";
import { emitAudit } from "@/lib/audit/emitAudit";
import type {
  AuditLogTarget,
  RecordAuditLogOptions,
} from "@/lib/tinybird/recordAuditLog";

const TASK_ACT = {
  created: "DATAROOM_TASK_CREATED",
  updated: "DATAROOM_TASK_UPDATED",
  deleted: "DATAROOM_TASK_DELETED",
  archived: "DATAROOM_TASK_ARCHIVED",
  restored: "DATAROOM_TASK_RESTORED",
  duplicated: "DATAROOM_TASK_DUPLICATED",
  sectionCreated: "DATAROOM_TASK_SECTION_CREATED",
  sectionUpdated: "DATAROOM_TASK_SECTION_UPDATED",
  sectionDeleted: "DATAROOM_TASK_SECTION_DELETED",
  commentCreated: "DATAROOM_TASK_COMMENT_CREATED",
  commentUpdated: "DATAROOM_TASK_COMMENT_UPDATED",
  commentDeleted: "DATAROOM_TASK_COMMENT_DELETED",
  submissionCreated: "DATAROOM_TASK_SUBMISSION_CREATED",
  submissionReviewed: "DATAROOM_TASK_SUBMISSION_REVIEWED",
  submissionUnderReview: "DATAROOM_TASK_SUBMISSION_UNDER_REVIEW",
  submissionClosed: "DATAROOM_TASK_SUBMISSION_CLOSED",
  submissionWaived: "DATAROOM_TASK_SUBMISSION_WAIVED",
  submissionReopened: "DATAROOM_TASK_SUBMISSION_REOPENED",
  actionUpserted: "DATAROOM_TASK_ACTION_UPSERTED",
  actionDeleted: "DATAROOM_TASK_ACTION_DELETED",
} as const satisfies Record<string, AuditAction>;

type TaskActor =
  | { type: "USER"; user: AuditUser }
  | {
      type: "VIEWER";
      id: string;
      email?: string | null | undefined;
      name?: string | null | undefined;
    };

type TaskCtx = {
  organizationId: string;
  dataRoomId: string;
  actor: TaskActor;
  operationId?: string | undefined;
};

function actorOf(actor: TaskActor): RecordAuditLogOptions["actor"] {
  return actor.type === "USER"
    ? userActor(actor.user)
    : {
        id: actor.id,
        name:
          actor.name?.trim() || actor.email?.trim() || ANONYMOUS_VIEWER_LABEL,
        email: actor.email ?? undefined,
        type: "VIEWER",
      };
}

export function memberTaskContext(
  user: AuditUser,
  organizationId: string,
  dataRoomId: string,
): TaskCtx {
  return { organizationId, dataRoomId, actor: { type: "USER", user } };
}

function emitTask(
  ctx: TaskCtx,
  action: AuditAction,
  target: AuditLogTarget,
  metadata?: Record<string, unknown> | undefined,
): void {
  void emitAudit(
    {
      organizationId: ctx.organizationId,
      dataroomId: ctx.dataRoomId,
      action,
      actor: actorOf(ctx.actor),
      operationId: ctx.operationId,
      targets: [target],
      ...(metadata ? { metadata } : {}),
    },
    "Dataroom task",
  );
}

type TaskRef = { id: string; title?: string | null | undefined };

function taskTarget(task: TaskRef): AuditLogTarget {
  return {
    type: "boardItem",
    id: task.id,
    ...(task.title ? { metadata: { name: task.title } } : {}),
  };
}

export function auditTaskCreated(ctx: TaskCtx & { task: TaskRef }): void {
  emitTask(ctx, TASK_ACT.created, taskTarget(ctx.task));
}

export function auditTaskUpdated(
  ctx: TaskCtx & {
    task: TaskRef;
    metadata?: Record<string, unknown> | undefined;
  },
): void {
  emitTask(ctx, TASK_ACT.updated, taskTarget(ctx.task), ctx.metadata);
}

export function auditTaskDeleted(
  ctx: TaskCtx & {
    task: TaskRef;
    metadata?: Record<string, unknown> | undefined;
  },
): void {
  emitTask(ctx, TASK_ACT.deleted, taskTarget(ctx.task), ctx.metadata);
}

export function auditTaskArchived(
  ctx: TaskCtx & { task: TaskRef; childCount?: number | undefined },
): void {
  emitTask(
    ctx,
    TASK_ACT.archived,
    taskTarget(ctx.task),
    ctx.childCount ? { childCount: ctx.childCount } : undefined,
  );
}

export function auditTaskRestored(
  ctx: TaskCtx & { task: TaskRef; childCount?: number | undefined },
): void {
  emitTask(
    ctx,
    TASK_ACT.restored,
    taskTarget(ctx.task),
    ctx.childCount ? { childCount: ctx.childCount } : undefined,
  );
}

export function auditTaskDuplicated(
  ctx: TaskCtx & { task: TaskRef; sourceTaskId: string },
): void {
  emitTask(ctx, TASK_ACT.duplicated, taskTarget(ctx.task), {
    sourceTaskId: ctx.sourceTaskId,
  });
}

export function auditTaskSectionCreated(
  ctx: TaskCtx & { section: { id: string; name: string } },
): void {
  emitTask(ctx, TASK_ACT.sectionCreated, {
    type: "boardSection",
    id: ctx.section.id,
    metadata: { name: ctx.section.name },
  });
}

export function auditTaskSectionUpdated(
  ctx: TaskCtx & {
    section: { id: string; name: string };
    previousName?: string | undefined;
  },
): void {
  emitTask(
    ctx,
    TASK_ACT.sectionUpdated,
    {
      type: "boardSection",
      id: ctx.section.id,
      metadata: { name: ctx.section.name },
    },
    ctx.previousName ? { previousName: ctx.previousName } : undefined,
  );
}

export function auditTaskSectionDeleted(
  ctx: TaskCtx & {
    section: { id: string; name: string };
    movedTaskCount?: number | undefined;
  },
): void {
  emitTask(
    ctx,
    TASK_ACT.sectionDeleted,
    {
      type: "boardSection",
      id: ctx.section.id,
      metadata: { name: ctx.section.name },
    },
    ctx.movedTaskCount ? { movedTaskCount: ctx.movedTaskCount } : undefined,
  );
}

const COMMENT_PREVIEW_MAX = 80;

/** Comment bodies are sanitized rich-text HTML; previews are plain text. */
function previewOf(body: string | null | undefined): string | undefined {
  const preview = body
    ?.replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!preview) return undefined;
  return preview.length <= COMMENT_PREVIEW_MAX
    ? preview
    : `${preview.slice(0, COMMENT_PREVIEW_MAX - 1)}…`;
}

function commentTarget(comment: {
  id: string;
  taskId: string;
  bodyPreview?: string | null | undefined;
}): AuditLogTarget {
  const preview = previewOf(comment.bodyPreview);
  return {
    type: "boardComment",
    id: comment.id,
    metadata: {
      taskId: comment.taskId,
      ...(preview ? { name: preview } : {}),
    },
  };
}

export function auditTaskCommentCreated(
  ctx: TaskCtx & { comment: Parameters<typeof commentTarget>[0] },
): void {
  emitTask(ctx, TASK_ACT.commentCreated, commentTarget(ctx.comment));
}

export function auditTaskCommentUpdated(
  ctx: TaskCtx & {
    comment: Parameters<typeof commentTarget>[0];
    previousBodyPreview?: string | null | undefined;
  },
): void {
  const previousName = previewOf(ctx.previousBodyPreview);
  emitTask(
    ctx,
    TASK_ACT.commentUpdated,
    commentTarget(ctx.comment),
    previousName ? { previousName } : undefined,
  );
}

export function auditTaskCommentDeleted(
  ctx: TaskCtx & { comment: Parameters<typeof commentTarget>[0] },
): void {
  emitTask(ctx, TASK_ACT.commentDeleted, commentTarget(ctx.comment));
}

export function auditTaskSubmissionCreated(
  ctx: TaskCtx & {
    submissionId: string;
    taskId: string;
    documentId: string;
  },
): void {
  emitTask(
    ctx,
    TASK_ACT.submissionCreated,
    { type: "boardSubmission", id: ctx.submissionId },
    { taskId: ctx.taskId, documentId: ctx.documentId },
  );
}

export function auditTaskSubmissionReviewed(
  ctx: TaskCtx & {
    submissionId: string;
    taskId: string;
    decision: "approve" | "reject";
    reason?: string | null | undefined;
  },
): void {
  emitTask(
    ctx,
    TASK_ACT.submissionReviewed,
    { type: "boardSubmission", id: ctx.submissionId },
    {
      taskId: ctx.taskId,
      decision: ctx.decision,
      ...(ctx.reason ? { reason: ctx.reason } : {}),
    },
  );
}

export function auditTaskSubmissionUnderReview(
  ctx: TaskCtx & { taskId: string; submissionIds?: readonly string[] },
): void {
  emitTask(
    ctx,
    TASK_ACT.submissionUnderReview,
    {
      type: "boardItem",
      id: ctx.taskId,
    },
    ctx.submissionIds?.length
      ? { pendingSubmissionIds: ctx.submissionIds }
      : undefined,
  );
}

export function auditTaskSubmissionClosed(
  ctx: TaskCtx & { taskId: string; submissionIds?: readonly string[] },
): void {
  emitTask(
    ctx,
    TASK_ACT.submissionClosed,
    { type: "boardItem", id: ctx.taskId },
    ctx.submissionIds?.length
      ? { supersededSubmissionIds: ctx.submissionIds }
      : undefined,
  );
}

export function auditTaskSubmissionWaived(
  ctx: TaskCtx & { taskId: string; submissionIds?: readonly string[] },
): void {
  emitTask(
    ctx,
    TASK_ACT.submissionWaived,
    { type: "boardItem", id: ctx.taskId },
    ctx.submissionIds?.length
      ? { supersededSubmissionIds: ctx.submissionIds }
      : undefined,
  );
}

export function auditTaskSubmissionReopened(
  ctx: TaskCtx & { submissionId: string; taskId: string; documentId: string },
): void {
  emitTask(
    ctx,
    TASK_ACT.submissionReopened,
    { type: "boardSubmission", id: ctx.submissionId },
    { taskId: ctx.taskId, documentId: ctx.documentId },
  );
}

export function auditTaskActionUpserted(
  ctx: TaskCtx & {
    taskId: string;
    actionId?: string | undefined;
    actionType: string;
    previousActionType?: string | null | undefined;
    linkName?: string | null | undefined;
    documentId?: string | null | undefined;
    uploadNodeId?: string | null | undefined;
  },
): void {
  emitTask(
    ctx,
    TASK_ACT.actionUpserted,
    {
      type: "boardItemAction",
      id: ctx.taskId,
      metadata: {
        taskId: ctx.taskId,
        ...(ctx.actionId ? { actionId: ctx.actionId } : {}),
      },
    },
    {
      actionType: ctx.actionType,
      ...(ctx.previousActionType && ctx.previousActionType !== ctx.actionType
        ? { previousActionType: ctx.previousActionType }
        : {}),
      ...(ctx.linkName ? { linkName: ctx.linkName } : {}),
      ...(ctx.documentId ? { documentId: ctx.documentId } : {}),
      ...(ctx.uploadNodeId ? { uploadNodeId: ctx.uploadNodeId } : {}),
    },
  );
}

export function auditTaskActionDeleted(
  ctx: TaskCtx & { taskId: string; submissionIds?: readonly string[] },
): void {
  emitTask(
    ctx,
    TASK_ACT.actionDeleted,
    {
      type: "boardItemAction",
      id: ctx.taskId,
      metadata: { taskId: ctx.taskId },
    },
    ctx.submissionIds?.length
      ? { supersededSubmissionIds: ctx.submissionIds }
      : undefined,
  );
}
