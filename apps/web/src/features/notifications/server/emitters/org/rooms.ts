import "server-only";

import { db } from "@hvelv/db";
import { dayKey } from "@hvelv/shared/lib/format";

import { plain, ref } from "@/features/notifications/server/emitters/text";
import { notifyUsers } from "@/features/notifications/server/notify";
import {
  resolveAdminIds,
  resolveOrgMemberIds,
} from "@/features/notifications/server/resolve";
import { encodeBody } from "@/features/notifications/shared/bodies";
import { roomPageUrl } from "@/lib/utils/routes/dataroomRoutes";

async function roomContext(organizationId: string, dataRoomId: string) {
  const [room, admins, members] = await Promise.all([
    db.query.dataRoom.findFirst({
      columns: { id: true, name: true, updatedAt: true },
      where: { id: dataRoomId, organizationId },
      with: { Organization: { columns: { slug: true } } },
    }),
    resolveAdminIds(db, organizationId),
    resolveOrgMemberIds(db, organizationId, dataRoomId),
  ]);
  if (!room) return null;
  return {
    ref: ref(room.name, "room", room.id),
    name: room.name,
    link: roomPageUrl(room.Organization.slug, room.id, "content"),
    admins,
    members,
    updatedAt: room.updatedAt,
  };
}

export async function notifyRoomMemberAdded(input: {
  organizationId: string;
  dataRoomId: string;
  viewerEmail?: string | null | undefined;
  membershipId: string;
  actorUserId?: string | null | undefined;
}): Promise<void> {
  const ctx = await roomContext(input.organizationId, input.dataRoomId);
  if (!ctx || ctx.admins.length === 0) return;

  await notifyUsers(db, {
    organizationId: input.organizationId,
    dataRoomId: input.dataRoomId,
    kind: "ROOM_MEMBER_ADDED",
    userIds: ctx.admins,
    body: encodeBody("roomMemberAdded", {
      viewer: plain(input.viewerEmail || "A viewer"),
      room: ctx.ref,
    }),
    deepLink: ctx.link,
    actorUserId: input.actorUserId,
    subscriptionKey: `room:${input.dataRoomId}:members`,
    dedupeKey: `room:member:add:${input.membershipId}`,
  });
}

export async function notifyRoomMemberRemoved(input: {
  organizationId: string;
  dataRoomId: string;
  viewerEmail?: string | null | undefined;
  groupId: string;
  viewerId: string;
  actorUserId?: string | null | undefined;
}): Promise<void> {
  const ctx = await roomContext(input.organizationId, input.dataRoomId);
  if (!ctx || ctx.admins.length === 0) return;

  // Epoch by the group's last membership transition so remove->re-add->
  // remove re-notifies instead of colliding with the first removal.
  const group = await db.query.ViewerGroup.findFirst({
    columns: { updatedAt: true },
    where: { id: input.groupId },
  });
  const epoch = group ? String(new Date(group.updatedAt).getTime()) : dayKey();
  await notifyUsers(db, {
    organizationId: input.organizationId,
    dataRoomId: input.dataRoomId,
    kind: "ROOM_MEMBER_REMOVED",
    userIds: ctx.admins,
    body: encodeBody("roomMemberRemoved", {
      viewer: ref(input.viewerEmail || "A viewer", "viewer", input.viewerId),
      room: ctx.ref,
    }),
    deepLink: ctx.link,
    actorUserId: input.actorUserId,
    subscriptionKey: `room:${input.dataRoomId}:members`,
    dedupeKey: `room:member:remove:${input.groupId}:${input.viewerId}:${epoch}`,
  });
}

export async function notifyRoomAccessChanged(input: {
  organizationId: string;
  dataRoomId: string;
  targetUserId: string;
  action: "exclude" | "restore";
  actorUserId?: string | null | undefined;
  /** Exclusion-cycle epoch captured by the caller before deleting the row
   *  (restore branch); falls back to the live row / day key. */
  epoch?: string | undefined;
}): Promise<void> {
  const ctx = await roomContext(input.organizationId, input.dataRoomId);
  if (!ctx) return;

  const day = dayKey();
  const excluded = input.action === "exclude";
  const member = await db.query.User.findFirst({
    columns: { email: true, name: true },
    where: { id: input.targetUserId },
  });
  const who = plain(member?.name.trim() || member?.email || "A member");
  const thread = `room:${input.dataRoomId}:members`;
  // Epoch by exclusion cycle: exclude->restore->exclude on the same day
  // must notify again. The exclusion row's createdAt is unique per cycle;
  // restore (row already gone) falls back to the day key.
  const exclusion = excluded
    ? await db.query.dataRoomExcludedMember.findFirst({
        columns: { createdAt: true },
        where: {
          dataRoomId: input.dataRoomId,
          userId: input.targetUserId,
        },
      })
    : null;
  const epoch = exclusion
    ? String(new Date(exclusion.createdAt).getTime())
    : (input.epoch ?? day);
  const dedupe = `room:access:${input.dataRoomId}:${input.targetUserId}:${input.action}:${epoch}`;
  const deepLink = ctx.link;
  // The just-excluded member's row must not link into the room they lost.
  const memberDeepLink = excluded ? null : ctx.link;

  // The affected member always hears it first-person; admins hear who.
  const adminIds = ctx.admins.filter((id) => id !== input.targetUserId);
  await notifyUsers(db, {
    organizationId: input.organizationId,
    dataRoomId: null,
    kind: excluded ? "ROOM_MEMBER_REMOVED" : "ROOM_MEMBER_ADDED",
    userIds: [input.targetUserId],
    body: encodeBody(excluded ? "roomAccessLostYou" : "roomAccessRegainedYou", {
      // Excluded members get the plain name: embedding the room ref token
      // would render a live link into the room they just lost.
      room: excluded ? plain(ctx.name) : ctx.ref,
    }),
    deepLink: memberDeepLink,
    actorUserId: input.actorUserId,
    subscriptionKey: thread,
    dedupeKey: dedupe,
  });
  if (adminIds.length === 0) return;
  await notifyUsers(db, {
    organizationId: input.organizationId,
    dataRoomId: input.dataRoomId,
    kind: excluded ? "ROOM_MEMBER_REMOVED" : "ROOM_MEMBER_ADDED",
    userIds: adminIds,
    body: encodeBody(
      excluded ? "roomAccessLostMember" : "roomAccessRegainedMember",
      { member: ref(who, "member", input.targetUserId), room: ctx.ref },
    ),
    deepLink,
    actorUserId: input.actorUserId,
    subscriptionKey: thread,
    dedupeKey: dedupe,
  });
}

export async function notifyRoomArchived(input: {
  organizationId: string;
  dataRoomId: string;
  archived: boolean;
  actorUserId?: string | null | undefined;
}): Promise<void> {
  const ctx = await roomContext(input.organizationId, input.dataRoomId);
  if (!ctx || ctx.members.length === 0) return;

  const action = input.archived ? "archived" : "unarchived";
  // Epoch by the room's last transition: archive->restore->archive must
  // notify again even within one day (day-key collisions were swallowed).
  const epoch = String(new Date(ctx.updatedAt).getTime());
  await notifyUsers(db, {
    organizationId: input.organizationId,
    dataRoomId: input.dataRoomId,
    kind: input.archived ? "ROOM_ARCHIVED" : "ROOM_UNARCHIVED",
    userIds: ctx.members,
    body: encodeBody(input.archived ? "roomArchived" : "roomRestored", {
      room: ctx.ref,
    }),
    deepLink: ctx.link,
    actorUserId: input.actorUserId,
    subscriptionKey: `room:${input.dataRoomId}`,
    dedupeKey: `room:${action}:${input.dataRoomId}:${epoch}`,
  });
}
