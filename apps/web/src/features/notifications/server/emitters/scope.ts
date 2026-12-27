import "server-only";

import { db } from "@hvelv/db";
import type { NotificationKind } from "@hvelv/db/enums";

import { ref } from "@/features/notifications/server/emitters/text";
import { notifyUsers } from "@/features/notifications/server/notify";
import { resolveAdminIds } from "@/features/notifications/server/resolve";
import { roomPageUrl } from "@/lib/utils/routes/dataroomRoutes";

export interface RoomScope {
  organizationId: string;
  dataRoomId: string;
  name: string | null;
  slug: string | null;
}

type RoomTrace = {
  prefix: "question" | "task" | "submission";
  id: string;
};

export function roomScope(
  room: {
    organizationId: string;
    name: string | null;
    Organization?: { slug: string | null } | null | undefined;
  },
  dataRoomId: string,
): RoomScope {
  return {
    organizationId: room.organizationId,
    dataRoomId,
    name: room.name,
    slug: room.Organization?.slug ?? null,
  };
}

/** Room name as a redirectable token; empty rooms stay unnamed prose. */
export function roomRef(scope: RoomScope): string {
  return ref(scope.name ?? "dataroom", "room", scope.dataRoomId);
}

/** Deep link for a thread. Questions open the thread; tasks land on the board. */
function roomTraceLink(scope: RoomScope, trace: RoomTrace): string {
  const base = roomPageUrl(
    scope.slug ?? scope.organizationId,
    scope.dataRoomId,
    trace.prefix === "question" ? "qa" : "tasks",
  );
  return trace.prefix === "question" ? `${base}?qaThread=${trace.id}` : base;
}

export interface RoomTopicInput {
  scope: RoomScope;
  kind: NotificationKind;
  trace: RoomTrace;
  body?: string | null | undefined;
  actorUserId?: string | null | undefined;
  dedupeKey?: string | undefined;
  userIds: string[];
}

/** Collaborators + extras (owner/assignees); room content never
 * broadcasts to every org member via the default audience. */
export async function roomTopicAudience(
  organizationId: string,
  extraUserIds: Array<string | null | undefined> = [],
): Promise<string[]> {
  const collaborators = await resolveAdminIds(db, organizationId);
  return [
    ...new Set([
      ...collaborators,
      ...extraUserIds.filter((id): id is string => !!id),
    ]),
  ];
}

export async function notifyRoomTopic(input: RoomTopicInput): Promise<number> {
  const userIds = input.userIds;

  const trace = `${input.trace.prefix}:${input.trace.id}`;
  return notifyUsers(db, {
    organizationId: input.scope.organizationId,
    dataRoomId: input.scope.dataRoomId,
    userIds,
    kind: input.kind,
    body: input.body ?? null,
    deepLink: roomTraceLink(input.scope, input.trace),
    subscriptionKey: trace,
    dedupeKey: input.dedupeKey,
    actorUserId: input.actorUserId,
  });
}
