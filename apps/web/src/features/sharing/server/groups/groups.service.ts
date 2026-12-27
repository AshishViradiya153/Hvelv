import { isAdmin } from "@/features/auth";
import { defined } from "@/lib/defined";

import "server-only";

import { waitUntil } from "@vercel/functions";

import { db, eq, fk, relatedCount, sql } from "@hvelv/db";
import { Link, ViewerGroup, ViewerGroupMembership } from "@hvelv/db/schema";
import {
  optionalPageQuery,
  resolvePageQuery,
  type PageQuery,
  type PageQueryInput,
} from "@hvelv/shared/api/pagination";
import { uniqAccessItems } from "@hvelv/shared/lib/accessList";

import {
  assertDataroomAllowed,
  assertListDataroomScope,
  assertNotLinkScoped,
  dataroomAllowed,
  isEmailMatched,
  type ApiActor,
} from "@/features/auth/server";
import { featureAllowed } from "@/features/billing/server";
import { getViewerGroups } from "@/features/content/server";
import { lockWritableRoomTx } from "@/features/datarooms/server";
import {
  emit,
  notifyRoomMemberAdded,
  notifyRoomMemberRemoved,
} from "@/features/notifications/server";
import { assertNotSelfInAllowList } from "@/features/sharing/server/groups/allowListSelfGuard";
import {
  archiveGroupCore,
  createGroupCore,
  deleteGroupCore,
  unarchiveGroupCore,
  updateGroupCore,
} from "@/features/sharing/server/groups/groupCrud";
import {
  assertGroupMembershipManager,
  assertRoomWritable,
} from "@/features/sharing/server/groups/groupNodePermissions";
import { keysetCondition, type CursorPosition } from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import {
  filterVisibleRooms,
  roomVisibleToActor,
} from "@/lib/api/roomExclusion";
import { resolveAuditUser } from "@/lib/audit/auditActor";
import { auditGroup, GROUP_ACT } from "@/lib/audit/dataroomAdminAudit";
import { isForeignKeyViolation } from "@/lib/db/pgDriverError";
import { andAll } from "@/lib/db/sqlPredicates";
import { parseTagIdsFromJson } from "@/lib/utils/misc/jsonMetadata";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

export { updateGroupNodePermissions } from "@/features/sharing/server/groups/groupNodePermissions";

export interface Group {
  id: string;
  name: string;
  description: string | null;
  dataroomId: string | null;
  organizationId: string;
  allowForEveryone: boolean;
  enableAllowList: boolean;
  allowList: string[];
  memberCount: number;
  linkCount: number;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  tagIds?: string[] | undefined;
}

export type ListGroupsFilters = PageQueryInput & {
  dataroomId?: string | undefined;
  tagIds?: string[] | undefined;
  isArchived?: boolean | undefined;
  take?: number | undefined;
  after?: CursorPosition | undefined;
};
function toGroup(
  row: {
    id: string;
    name: string;
    description: string | null;
    dataRoomId: string | null;
    organizationId: string;
    allowForEveryone: boolean;
    enableAllowList: boolean;
    allowList: string[] | null;
    archivedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    tagIds?: string[] | undefined;
  },
  counts: {
    memberships: number;
    links: number;
  },
): Group {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    dataroomId: row.dataRoomId,
    organizationId: row.organizationId,
    allowForEveryone: row.allowForEveryone,
    enableAllowList: row.enableAllowList,
    allowList: row.allowList ?? [],
    memberCount: counts.memberships,
    linkCount: counts.links,
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    tagIds: row.tagIds,
  };
}
export async function listGroups(actor: ApiActor, filters: ListGroupsFilters) {
  if (actor.dataroomIds && actor.dataroomIds.length === 0) {
    return { groups: [], total: 0 };
  }
  assertListDataroomScope(
    actor,
    filters.dataroomId,
    "Link-scoped keys cannot list groups",
  );
  if (
    filters.dataroomId &&
    !(await roomVisibleToActor(filters.dataroomId, actor))
  ) {
    return { groups: [], total: 0 };
  }
  const page = optionalPageQuery({
    page: filters.page,
    perPage: filters.perPage,
  });
  const visibleRoomIds =
    actor.dataroomIds && filters.dataroomId === undefined
      ? await filterVisibleRooms(actor, actor.dataroomIds)
      : undefined;
  if (visibleRoomIds && visibleRoomIds.length === 0) {
    return { groups: [], total: 0 };
  }
  // Members never see rooms they are excluded from.
  let excludedRoomIds: string[] | undefined;
  if (
    filters.dataroomId === undefined &&
    !actor.dataroomIds &&
    !isAdmin(actor.role)
  ) {
    const excluded = await db.query.dataRoomExcludedMember.findMany({
      columns: { dataRoomId: true },
      where: { userId: actor.userId },
    });
    excludedRoomIds = excluded.map((row) => row.dataRoomId);
  }
  const result = await getViewerGroups({
    organizationId: actor.organizationId,
    dataRoomId: filters.dataroomId,
    tagIds: filters.tagIds,
    isArchived: filters.isArchived ?? false,
    ...(filters.take !== undefined
      ? { take: filters.take, after: filters.after }
      : page
        ? { page: page.page, perPage: page.perPage }
        : {}),
    ...(visibleRoomIds && visibleRoomIds.length > 0
      ? { dataRoomIds: visibleRoomIds }
      : {}),
    ...(excludedRoomIds && excludedRoomIds.length > 0
      ? { excludedRoomIds }
      : {}),
  });
  return {
    groups: result.groups.map((group) =>
      toGroup(
        {
          id: group.id,
          name: group.name,
          description: group.description,
          dataRoomId: group.dataRoomId,
          organizationId: group.organizationId,
          allowForEveryone: group.allowForEveryone,
          enableAllowList: group.enableAllowList,
          allowList: group.allowList,
          archivedAt: group.archivedAt,
          createdAt: group.createdAt,
          updatedAt: group.updatedAt,
          tagIds: group.tagIds,
        },
        group._count,
      ),
    ),
    total: result.total,
  };
}
export async function findGroup(
  actor: ApiActor,
  id: string,
): Promise<Group | null> {
  if (actor.linkIds) return null;
  const row = await db.query.ViewerGroup.findFirst({
    columns: {
      id: true,
      name: true,
      description: true,
      dataRoomId: true,
      allowForEveryone: true,
      enableAllowList: true,
      allowList: true,
      organizationId: true,
      archivedAt: true,
      createdAt: true,
      updatedAt: true,
      tags: true,
    },
    extras: {
      membershipsCount: (t) =>
        relatedCount(
          ViewerGroupMembership,
          sql`${fk(ViewerGroupMembership.groupId)} = ${t.id}`,
        ),
      linksCount: (t) => relatedCount(Link, sql`${fk(Link.groupId)} = ${t.id}`),
    },
    where: { id, organizationId: actor.organizationId },
  });
  if (!row) return null;
  if (!dataroomAllowed(actor, row.dataRoomId)) return null;
  if (row.dataRoomId && !(await roomVisibleToActor(row.dataRoomId, actor)))
    return null;
  return toGroup(
    { ...row, tagIds: parseTagIdsFromJson(row.tags) },
    {
      memberships: row.membershipsCount,
      links: row.linksCount,
    },
  );
}
export type CreateGroupInput = {
  name: string;
  description?: string | null | undefined;
  dataroomId?: string | null | undefined;
  allowForEveryone?: boolean | undefined;
  enableAllowList?: boolean | undefined;
  allowList?: string[] | undefined;
};
export async function createGroup(
  actor: ApiActor,
  input: CreateGroupInput,
): Promise<Group> {
  assertNotLinkScoped(actor, "Link-scoped keys cannot create groups");
  // Public-admission or allow-listed creation is a sharing act.
  if (
    input.allowForEveryone ||
    (input.allowList && input.allowList.length > 0)
  ) {
    assertGroupMembershipManager(actor);
    await assertNotSelfInAllowList(actor, input.allowList ?? []);
  }
  if (actor.dataroomIds) {
    assertDataroomAllowed(actor, input.dataroomId);
  }
  if (
    input.dataroomId &&
    !(await roomVisibleToActor(input.dataroomId, actor))
  ) {
    throw new ApiError({ code: "not_found", message: "Dataroom not found" });
  }
  if (!(await featureAllowed(actor.organizationId, "dataroomGroups"))) {
    throw new ApiError({
      code: "forbidden",
      message: "Dataroom groups require Business+ or higher.",
    });
  }
  const result = await createGroupCore(
    actor.organizationId,
    {
      name: input.name.trim(),
      description: input.description ?? null,
      allowForEveryone: input.allowForEveryone ?? false,
      enableAllowList: input.enableAllowList,
      allowList: input.allowList,
      dataRoomId: input.dataroomId ?? null,
    },
    { userId: actor.userId },
  );
  if (!result.ok) {
    if (result.error === "not_found") {
      throw new ApiError({ code: "not_found", message: "Dataroom not found" });
    }
    if (result.error === "conflict") {
      throw new ApiError({
        code: "conflict",
        message: "A group with this name already exists",
      });
    }
    throw new ApiError({ code: "bad_request", message: "Group create failed" });
  }
  const created = await findGroup(actor, result.data.group.id);
  if (!created) {
    throw new ApiError({ code: "bad_request", message: "Group create failed" });
  }
  enqueueWebhooks(actor.organizationId, result.data.dispatch);
  auditGroup(
    actor.organizationId,
    await resolveAuditUser(actor.userId),
    result.data.group,
    GROUP_ACT.created,
  );
  return created;
}
export type UpdateGroupInput = {
  name?: string | undefined;
  description?: string | null | undefined;
  allowForEveryone?: boolean | undefined;
  /** Full replacement allow-list when provided (removals included). */
  allowList?: string[] | undefined;
};
export async function updateGroup(
  actor: ApiActor,
  id: string,
  input: UpdateGroupInput,
  ifMatch?: number | null,
): Promise<Group | null> {
  assertNotLinkScoped(actor, "Link-scoped keys cannot update groups");
  const existing = await findGroup(actor, id);
  if (!existing) return null;
  // Flipping public admission or replacing the allow-list is a sharing act.
  if (
    (input.allowForEveryone !== undefined &&
      input.allowForEveryone !== existing.allowForEveryone) ||
    input.allowList !== undefined
  ) {
    assertGroupMembershipManager(actor);
    if (input.allowList !== undefined) {
      await assertNotSelfInAllowList(actor, input.allowList);
    }
  }
  if (
    input.name === undefined &&
    input.description === undefined &&
    input.allowForEveryone === undefined &&
    input.allowList === undefined
  ) {
    throw new ApiError({ code: "bad_request", message: "No fields to update" });
  }
  const result = await updateGroupCore(
    actor.organizationId,
    {
      groupId: id,
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.allowForEveryone !== undefined
        ? { allowForEveryone: input.allowForEveryone }
        : {}),
      ...(input.allowList !== undefined
        ? { allowList: uniqAccessItems(input.allowList) }
        : {}),
    },
    { userId: actor.userId, ifMatch },
  );
  if (!result.ok) {
    if (result.error === "not_found") return null;
    if (result.error === "conflict") {
      throw new ApiError({
        code: "conflict",
        message: "A group with this name already exists",
      });
    }
    if (result.error === "archived") {
      throw new ApiError({
        code: "conflict",
        message: "Archived groups cannot be edited. Unarchive it first.",
      });
    }
    throw new ApiError({ code: "bad_request", message: "Group update failed" });
  }
  if (result.data.auditChanged) {
    auditGroup(
      actor.organizationId,
      await resolveAuditUser(actor.userId),
      result.data.group,
      GROUP_ACT.updated,
    );
  }
  enqueueWebhooks(actor.organizationId, result.data.dispatch);
  return findGroup(actor, id);
}
export async function archiveGroup(
  actor: ApiActor,
  id: string,
  ifMatch?: number | null,
): Promise<Group | null> {
  assertNotLinkScoped(actor, "Link-scoped keys cannot archive groups");
  const existing = await findGroup(actor, id);
  if (!existing) return null;
  const result = await archiveGroupCore(actor.organizationId, id, {
    userId: actor.userId,
    ifMatch,
  });
  if (!result.ok) {
    if (result.error === "not_found") return null;
    throw new ApiError({
      code: "bad_request",
      message: "Group archive failed",
    });
  }
  enqueueWebhooks(actor.organizationId, result.data.dispatch);
  if (result.data.changed) {
    auditGroup(
      actor.organizationId,
      await resolveAuditUser(actor.userId),
      result.data.group,
      GROUP_ACT.archived,
    );
  }
  return findGroup(actor, id);
}
export async function unarchiveGroup(
  actor: ApiActor,
  id: string,
  ifMatch?: number | null,
): Promise<Group | null> {
  assertNotLinkScoped(actor, "Link-scoped keys cannot unarchive groups");
  const existing = await findGroup(actor, id);
  if (!existing) return null;
  const result = await unarchiveGroupCore(actor.organizationId, id, {
    userId: actor.userId,
    ifMatch,
  });
  if (!result.ok) {
    if (result.error === "not_found") return null;
    if (result.error === "conflict") {
      throw new ApiError({
        code: "conflict",
        message:
          "An active group with this name already exists. Rename the active group before restoring this one.",
      });
    }
    throw new ApiError({
      code: "bad_request",
      message: "Group unarchive failed",
    });
  }
  enqueueWebhooks(actor.organizationId, result.data.dispatch);
  if (result.data.changed) {
    auditGroup(
      actor.organizationId,
      await resolveAuditUser(actor.userId),
      result.data.group,
      GROUP_ACT.unarchived,
    );
  }
  return findGroup(actor, id);
}
export async function deleteGroup(
  actor: ApiActor,
  id: string,
  ifMatch?: number | null,
): Promise<boolean> {
  assertNotLinkScoped(actor, "Link-scoped keys cannot delete groups");
  const existing = await findGroup(actor, id);
  if (!existing) return false;
  const result = await deleteGroupCore(actor.organizationId, id, {
    userId: actor.userId,
    ifMatch,
  });
  if (!result.ok) {
    if (result.error === "not_archived") {
      throw new ApiError({
        code: "conflict",
        message: "Archive the group before deleting it permanently.",
      });
    }
    return false;
  }
  enqueueWebhooks(actor.organizationId, result.data.dispatch);
  auditGroup(
    actor.organizationId,
    await resolveAuditUser(actor.userId),
    result.data.group,
    GROUP_ACT.deleted,
  );
  return true;
}
export interface GroupMember {
  id: string;
  membershipId: string;
  email: string;
  verified: boolean;
  createdAt: Date;
  addedAt: Date;
}
/** The dashboard pages by offset; v1 reads `take` rows after `after`. */
export type GroupMembersWindow =
  | { kind: "page"; page: PageQuery }
  | { kind: "keyset"; take: number; after?: CursorPosition | undefined };
export async function listGroupMembers(
  actor: ApiActor,
  groupId: string,
  window: GroupMembersWindow,
): Promise<GroupMember[] | null> {
  const group = await findGroup(actor, groupId);
  if (!group) return null;
  const clamped = window.kind === "page" ? resolvePageQuery(window.page) : null;
  const after = window.kind === "keyset" ? window.after : undefined;
  const rows = await db.query.ViewerGroupMembership.findMany({
    columns: { id: true, createdAt: true },
    where: {
      groupId,
      ...(after
        ? {
            RAW: (t) => keysetCondition(t.createdAt, t.id, after, "desc"),
          }
        : {}),
    },
    with: {
      Viewer: {
        columns: { id: true, email: true, verified: true, createdAt: true },
      },
    },
    // `id` breaks createdAt ties: without it pages can repeat or skip rows.
    orderBy: { createdAt: "desc", id: "desc" },
    ...(clamped
      ? {
          offset: (clamped.page - 1) * clamped.perPage,
          limit: clamped.perPage,
        }
      : { limit: window.kind === "keyset" ? window.take : undefined }),
  });
  return rows.map((row) => ({
    id: row.Viewer.id,
    membershipId: row.id,
    email: row.Viewer.email,
    verified: row.Viewer.verified,
    createdAt: row.Viewer.createdAt,
    addedAt: row.createdAt,
  }));
}
export type AddGroupMemberInput =
  | {
      viewerId: string;
      email?: undefined;
    }
  | {
      viewerId?: undefined;
      email: string;
    };
export async function addGroupMember(
  actor: ApiActor,
  groupId: string,
  input: AddGroupMemberInput,
): Promise<GroupMember | null> {
  assertNotLinkScoped(actor, "Link-scoped keys cannot modify group members");
  assertGroupMembershipManager(actor);
  const group = await db.query.ViewerGroup.findFirst({
    columns: { id: true, dataRoomId: true, archivedAt: true },
    where: { id: groupId, organizationId: actor.organizationId },
  });
  if (!group || group.archivedAt) return null;
  if (!dataroomAllowed(actor, group.dataRoomId)) return null;
  if (group.dataRoomId && !(await roomVisibleToActor(group.dataRoomId, actor)))
    return null;
  await assertRoomWritable(actor, group.dataRoomId);
  const viewer = await db.query.Viewer.findFirst({
    columns: { id: true, email: true, verified: true, createdAt: true },
    where:
      input.viewerId !== undefined
        ? { id: input.viewerId, organizationId: actor.organizationId }
        : {
            email: input.email.toLowerCase(),
            organizationId: actor.organizationId,
          },
  });
  if (!viewer) {
    if (actor.dataroomIds) return null;
    throw new ApiError({ code: "not_found", message: "Viewer not found" });
  }
  // Self-admission guard: an actor must never add their own identity as
  // an external viewer (that converts internal access into group access
  // through the back door, on every transport).
  const actorUser = await db.query.User.findFirst({
    columns: { email: true },
    where: { id: actor.userId },
  });
  if (
    actorUser &&
    viewer.email.toLowerCase() === actorUser.email.toLowerCase()
  ) {
    throw new ApiError({
      code: "forbidden",
      message: "You cannot add yourself to a viewer group",
    });
  }
  // Atomic upsert under a group-row lock: concurrent double-adds collapse
  // to one row (conflict, not 500), and an archive racing the pre-read
  // cannot admit a member into an archived group.
  let membership: { id: string; createdAt: Date } | undefined;
  try {
    const outcome = await db.transaction(async (tx) => {
      // Canonical lock order room→group (perms tx locks room then grantee;
      // inverting here deadlocks against it via the FK key-share).
      if (group.dataRoomId)
        await lockWritableRoomTx(tx, group.dataRoomId, actor.organizationId);
      const [lockedGroup] = await tx
        .select({ archivedAt: ViewerGroup.archivedAt })
        .from(ViewerGroup)
        .where(eq(ViewerGroup.id, groupId))
        .for("update")
        .limit(1);
      if (!lockedGroup || lockedGroup.archivedAt) return "gone" as const;
      const [inserted] = await tx
        .insert(ViewerGroupMembership)
        .values({ groupId, viewerId: viewer.id })
        .onConflictDoNothing()
        .returning({
          id: ViewerGroupMembership.id,
          createdAt: ViewerGroupMembership.createdAt,
        });
      return inserted ?? ("duplicate" as const);
    });
    if (outcome === "gone") return null;
    membership = outcome === "duplicate" ? undefined : outcome;
  } catch (error) {
    // Group or viewer deleted between our reads and this insert.
    if (isForeignKeyViolation(error)) return null;
    throw error;
  }
  if (!membership) {
    throw new ApiError({
      code: "conflict",
      message: "Viewer is already a member of this group",
    });
  }
  if (group.dataRoomId) {
    waitUntil(
      emit("room:member-added", () =>
        notifyRoomMemberAdded({
          organizationId: actor.organizationId,
          dataRoomId: defined(group.dataRoomId),
          viewerEmail: viewer.email,
          membershipId: membership.id,
          actorUserId: actor.userId,
        }),
      ),
    );
  }
  return {
    id: viewer.id,
    membershipId: membership.id,
    email: viewer.email,
    verified: viewer.verified,
    createdAt: viewer.createdAt,
    addedAt: membership.createdAt,
  };
}
export type MemberRemovalOutcome =
  "removed" | "group_missing" | "member_missing" | "domain_admitted";
export async function removeGroupMember(
  actor: ApiActor,
  groupId: string,
  viewerId: string,
): Promise<MemberRemovalOutcome> {
  assertNotLinkScoped(actor, "Link-scoped keys cannot modify group members");
  assertGroupMembershipManager(actor);
  const group = await db.query.ViewerGroup.findFirst({
    columns: {
      id: true,
      dataRoomId: true,
      archivedAt: true,
      allowList: true,
    },
    where: { id: groupId, organizationId: actor.organizationId },
  });
  if (!group || group.archivedAt || !dataroomAllowed(actor, group.dataRoomId)) {
    return "group_missing";
  }
  if (
    group.dataRoomId &&
    !(await roomVisibleToActor(group.dataRoomId, actor))
  ) {
    return "group_missing";
  }
  await assertRoomWritable(actor, group.dataRoomId);
  const viewer = await db.query.Viewer.findFirst({
    columns: { id: true, email: true },
    where: { id: viewerId, organizationId: actor.organizationId },
  });
  if (!viewer) return "member_missing";
  // Removing membership must also strip the allow-list entry, or the email keeps passing the gate.
  // Lock the group row and recompute from it — the pre-tx snapshot would clobber concurrent edits.
  const outcome = await db.transaction(async (tx) => {
    if (group.dataRoomId)
      await lockWritableRoomTx(tx, group.dataRoomId, actor.organizationId);
    const [lockedGroup] = await tx
      .select({ allowList: ViewerGroup.allowList })
      .from(ViewerGroup)
      .where(eq(ViewerGroup.id, groupId))
      .for("update")
      .limit(1);
    const currentAllowList = lockedGroup?.allowList ?? group.allowList ?? [];
    const nextAllowList = currentAllowList.filter(
      (entry) => entry.toLowerCase() !== viewer.email.toLowerCase(),
    );
    // @domain admission survives exact stripping: refuse removal here
    // (the gate would not honor the claimed revocation).
    if (nextAllowList.some((entry) => isEmailMatched(viewer.email, entry))) {
      return { rows: [], domainAdmitted: true };
    }
    const rows = await tx
      .delete(ViewerGroupMembership)
      .where(
        andAll(
          eq(ViewerGroupMembership.groupId, groupId),
          eq(ViewerGroupMembership.viewerId, viewerId),
        ),
      )
      .returning({ id: ViewerGroupMembership.id });
    const stripped = nextAllowList.length !== currentAllowList.length;
    if (rows.length > 0 && stripped) {
      await tx
        .update(ViewerGroup)
        .set({
          allowList: nextAllowList,
          enableAllowList: nextAllowList.length > 0,
          updatedAt: new Date(),
        })
        .where(eq(ViewerGroup.id, groupId));
    } else if (stripped) {
      // No membership row (materialization is best-effort), but the
      // allow-list entry itself still admits this viewer — strip it anyway.
      await tx
        .update(ViewerGroup)
        .set({
          allowList: nextAllowList,
          enableAllowList: nextAllowList.length > 0,
          updatedAt: new Date(),
        })
        .where(eq(ViewerGroup.id, groupId));
    } else if (rows.length > 0) {
      // Membership transitions bump updatedAt: removal notifications
      // epoch their dedupe keys on it (remove->re-add->remove must
      // re-notify instead of colliding with the first removal).
      await tx
        .update(ViewerGroup)
        .set({ updatedAt: new Date() })
        .where(eq(ViewerGroup.id, groupId));
    }
    return { rows, domainAdmitted: false, stripped };
  });
  if (outcome.domainAdmitted) return "domain_admitted";
  if (outcome.rows.length === 0 && !outcome.stripped) return "member_missing";
  if (group.dataRoomId) {
    waitUntil(
      emit("room:member-removed", () =>
        notifyRoomMemberRemoved({
          organizationId: actor.organizationId,
          dataRoomId: defined(group.dataRoomId),
          viewerEmail: viewer.email,
          groupId,
          viewerId,
          actorUserId: actor.userId,
        }),
      ),
    );
  }
  return "removed";
}
