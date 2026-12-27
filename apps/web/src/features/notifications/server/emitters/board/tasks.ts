import "server-only";

import { and, db, eq, inArray, sql, type DbOrTx } from "@hvelv/db";
import { Member, User } from "@hvelv/db/schema";
import { dayKey } from "@hvelv/shared/lib/format";
import { htmlToPlainText } from "@hvelv/shared/lib/html";

import { overdueWeekKey } from "@/features/notifications/server/emitters/keys";
import {
  notifyRoomTopic,
  roomRef,
  roomScope,
  type RoomScope,
} from "@/features/notifications/server/emitters/scope";
import { plain } from "@/features/notifications/server/emitters/text";
import { encodeBody } from "@/features/notifications/shared/bodies";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { decText } from "@/lib/crypto/encrypt";

type TaskCtx = {
  scope: RoomScope;
  title: string;
  status: string;
  createdByUserId: string | null;
  assigneeIds: string[];
  updatedAt: Date;
};

async function taskContextsBatch(itemIds: string[]) {
  const out = new Map<string, TaskCtx>();
  const unique = [...new Set(itemIds)];
  if (unique.length === 0) return out;

  const items = await db.query.dataRoomBoardItem.findMany({
    columns: {
      id: true,
      title: true,
      dataRoomId: true,
      status: true,
      createdByUserId: true,
      updatedAt: true,
    },
    where: { id: { in: unique } },
    with: {
      dataRoom: {
        columns: { name: true, organizationId: true },
        with: { Organization: { columns: { slug: true } } },
      },
      dataRoomBoardItemAssignees: { columns: { userId: true } },
    },
  });

  for (const item of items) {
    out.set(item.id, {
      scope: roomScope(item.dataRoom, item.dataRoomId),
      title: item.title,
      status: item.status,
      createdByUserId: item.createdByUserId,
      assigneeIds: [
        ...new Set(item.dataRoomBoardItemAssignees.map((a) => a.userId)),
      ],
      updatedAt: item.updatedAt,
    });
  }
  return out;
}

async function taskContext(itemId: string) {
  return (await taskContextsBatch([itemId])).get(itemId) ?? null;
}

/** Due/overdue reminders are meaningless once the task leaves active work. */
function isActionable(status: string | null): boolean {
  return status === "OPEN" || status === "IN_PROGRESS";
}

/** Assignees plus the creator; actor-self is dropped centrally by filterRecipients. */
function taskWatchers(ctx: {
  assigneeIds: string[];
  createdByUserId: string | null;
}): string[] {
  return [...new Set([...ctx.assigneeIds, ctx.createdByUserId])].filter(
    (id): id is string => !!id,
  );
}

export async function notifyTaskAssigned(
  itemId: string,
  assigneeIds: string[],
  actorUserId?: string | null,
): Promise<void> {
  if (assigneeIds.length === 0) return;
  const ctx = await taskContext(itemId);
  if (!ctx) return;

  await notifyRoomTopic({
    scope: ctx.scope,
    kind: "TASK_ASSIGNED",
    trace: { prefix: "task", id: itemId },
    body: encodeBody("taskAssigned", {
      room: roomRef(ctx.scope),
      title: plain(ctx.title),
    }),
    actorUserId,
    userIds: assigneeIds,
    dedupeKey: `task:assigned:${itemId}:${[...assigneeIds].sort().join(",")}:${actorUserId ?? ""}:${ctx.updatedAt.getTime()}`,
  });
}

export async function notifyTaskCommented(commentId: string): Promise<void> {
  const comment = await db.query.dataRoomBoardItemComment.findFirst({
    columns: { id: true, itemId: true, userId: true, body: true },
    where: { id: commentId },
  });
  if (!comment) return;
  const ctx = await taskContext(comment.itemId);
  if (!ctx) return;

  const watchers = taskWatchers(ctx);
  await notifyRoomTopic({
    scope: ctx.scope,
    kind: "TASK_COMMENTED",
    trace: { prefix: "task", id: comment.itemId },
    body: encodeBody("taskCommented", {
      room: roomRef(ctx.scope),
      title: plain(ctx.title),
    }),
    actorUserId: comment.userId,
    userIds: watchers,
    dedupeKey: `task:comment:${commentId}`,
  });

  await notifyMentioned(db, {
    scope: ctx.scope,
    kind: "TASK_COMMENTED",
    trace: { prefix: "task", id: comment.itemId },
    body: encodeBody("taskMentioned", {
      room: roomRef(ctx.scope),
      title: plain(ctx.title),
    }),
    encryptedBody: comment.body,
    actorUserId: comment.userId,
    alreadyNotified: watchers,
    dedupeKey: `task:comment:mention:${commentId}`,
  });
}

/** Mention-only rows skip already-notified watchers; viewer content is never scanned. */
const MENTION_RE = /@([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;

async function notifyMentioned(
  tx: DbOrTx,
  input: {
    scope: RoomScope;
    kind: "TASK_COMMENTED";
    trace: { prefix: "task"; id: string };
    body?: string | null | undefined;
    encryptedBody: string;
    actorUserId?: string | null | undefined;
    alreadyNotified: string[];
    dedupeKey: string;
  },
): Promise<void> {
  let commentText: string;
  try {
    commentText = htmlToPlainText(decText(input.encryptedBody));
  } catch {
    return;
  }
  const tokens = new Set(
    [...commentText.matchAll(MENTION_RE)]
      .map((m) => m[1]?.trim().toLowerCase())
      .filter((e): e is string => !!e),
  );
  if (tokens.size === 0) return;

  const members = await tx
    .select({ userId: Member.userId })
    .from(Member)
    .innerJoin(User, eq(Member.userId, User.id))
    .where(
      and(
        eq(Member.organizationId, input.scope.organizationId),
        inArray(sql`lower(${User.email})`, [...tokens]),
      ),
    );
  const notifiedSet = new Set(input.alreadyNotified);
  const mentioned = members
    .map((member) => member.userId)
    .filter((id) => id && !notifiedSet.has(id));
  if (mentioned.length === 0) return;

  await notifyRoomTopic({
    scope: input.scope,
    kind: input.kind,
    trace: input.trace,
    body: input.body ?? null,
    actorUserId: input.actorUserId,
    userIds: mentioned,
    dedupeKey: input.dedupeKey,
  });
}

export async function notifyTasksDueBatch(
  items: Array<{ id: string; dueAt: Date }>,
): Promise<number> {
  if (items.length === 0) return 0;
  const ctxById = await taskContextsBatch(items.map((i) => i.id));
  const outcomes = await mapWithConcurrency(items, 8, async (item) => {
    try {
      const ctx = ctxById.get(item.id);
      if (ctx && isActionable(ctx.status)) {
        const day = dayKey(item.dueAt);
        await notifyRoomTopic({
          scope: ctx.scope,
          kind: "TASK_DUE",
          trace: { prefix: "task", id: item.id },
          body: encodeBody("taskDue", {
            day,
            room: roomRef(ctx.scope),
            title: plain(ctx.title),
          }),
          userIds: taskWatchers(ctx),
          dedupeKey: `task:due:${item.id}:${day}`,
        });
      }
      return true;
    } catch (error) {
      console.error("notifyTasksDueBatch item failed", {
        taskId: item.id,
        error: error instanceof Error ? error.name : "unknown",
      });
      return false;
    }
  });
  const failed = outcomes.filter((ok) => !ok).length;
  if (failed > 0) {
    throw new Error(
      `${failed} of ${items.length} task-due notifications failed`,
    );
  }
  return items.length;
}

export async function notifyTasksOverdueBatch(
  itemIds: string[],
  now = new Date(),
): Promise<number> {
  if (itemIds.length === 0) return 0;
  const ctxById = await taskContextsBatch(itemIds);
  const outcomes = await mapWithConcurrency(itemIds, 8, async (itemId) => {
    try {
      const ctx = ctxById.get(itemId);
      if (ctx && isActionable(ctx.status)) {
        await notifyRoomTopic({
          scope: ctx.scope,
          kind: "TASK_OVERDUE",
          trace: { prefix: "task", id: itemId },
          body: encodeBody("taskOverdue", {
            room: roomRef(ctx.scope),
            title: plain(ctx.title),
          }),
          userIds: taskWatchers(ctx),
          dedupeKey: overdueWeekKey(itemId, now),
        });
      }
      return true;
    } catch (error) {
      console.error("notifyTasksOverdueBatch item failed", {
        taskId: itemId,
        error: error instanceof Error ? error.name : "unknown",
      });
      return false;
    }
  });
  const failed = outcomes.filter((ok) => !ok).length;
  if (failed > 0) {
    throw new Error(
      `${failed} of ${itemIds.length} task-overdue notifications failed`,
    );
  }
  return itemIds.length;
}

export async function notifyTaskStatus(
  itemId: string,
  status: string,
  actorUserId?: string | null,
): Promise<void> {
  const ctx = await taskContext(itemId);
  if (!ctx) return;

  await notifyRoomTopic({
    scope: ctx.scope,
    kind: "TASK_STATUS",
    trace: { prefix: "task", id: itemId },
    body: encodeBody("taskStatus", {
      // Raw enum: localized at render (bodyMessages), never English prose.
      status,
      room: roomRef(ctx.scope),
      title: plain(ctx.title),
    }),
    actorUserId,
    userIds: taskWatchers(ctx),
    dedupeKey: `task:status:${itemId}:${status}:${actorUserId ?? ""}:${ctx.updatedAt.getTime()}`,
  });
}
