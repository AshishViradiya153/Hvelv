import { defined } from "@/lib/defined";

import "server-only";

import { db, eq, ilike, inArray, isNull, ne } from "@hvelv/db";
import { Link, ViewerGroup, ViewerGroupMembership } from "@hvelv/db/schema";
import { escapeLikePattern } from "@hvelv/shared/lib/escapeLike";

import { isEmailMatched } from "@/features/auth/server";
import { bumpDocumentLinkCounts } from "@/features/documents/server";
import { revalidateLinks } from "@/features/links/server";
import { claimRowVersion, VERSIONED } from "@/lib/api/rowVersion";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { isUniqueViolation } from "@/lib/db/pgDriverError";
import { andAll } from "@/lib/db/sqlPredicates";
import { deleteStoredWatermarkImage } from "@/lib/utils/watermark/watermarkImageUpload";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { buildObjectDispatch } from "@/lib/webhooks/objectDispatch";

function groupNameLockKey(
  organizationId: string,
  dataRoomId: string | null | undefined,
  name: string,
): string {
  return `groupname:${organizationId}:${dataRoomId ?? ""}:${name.toLowerCase()}`;
}
type GroupError =
  "not_found" | "conflict" | "failed" | "archived" | "not_archived";
export interface GroupRecord {
  id: string;
  name: string;
  description: string | null;
  dataRoomId: string | null;
  organizationId: string;
  allowForEveryone: boolean;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
export type GroupRef = Pick<GroupRecord, "id" | "name" | "dataRoomId">;
export type GroupOutcome<T> =
  | {
      ok: true;
      data: T;
    }
  | {
      ok: false;
      error: GroupError;
    };
export interface CreateGroupInput {
  name: string;
  description?: string | null | undefined;
  allowForEveryone?: boolean | undefined;
  enableAllowList?: boolean | undefined;
  allowList?: string[] | undefined;
  dataRoomId?: string | null | undefined;
}
export async function createGroupCore(
  organizationId: string,
  input: CreateGroupInput,
  context?: {
    userId?: string | null | undefined;
  },
): Promise<
  GroupOutcome<{
    group: GroupRecord;
    dispatch: Dispatch | null;
  }>
> {
  return db.transaction(async (tx) => {
    await advisoryXactLock(
      tx,
      groupNameLockKey(organizationId, input.dataRoomId, input.name),
    );
    if (input.dataRoomId) {
      const dataroom = await tx.query.dataRoom.findFirst({
        columns: { id: true },
        where: {
          id: input.dataRoomId,
          organizationId,
        },
      });
      if (!dataroom) {
        return { ok: false, error: "not_found" } as const;
      }
    }
    const existingGroup = await tx.query.ViewerGroup.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, organizationId),
            input.dataRoomId
              ? eq(t.dataRoomId, input.dataRoomId)
              : isNull(t.dataRoomId),
            isNull(t.archivedAt),
            ilike(t.name, escapeLikePattern(input.name)),
          ),
      },
    });
    if (existingGroup) {
      return { ok: false, error: "conflict" } as const;
    }
    const enableAllowList = input.enableAllowList ?? false;
    try {
      const [group] = await tx
        .insert(ViewerGroup)
        .values({
          name: input.name,
          description: input.description || null,
          allowForEveryone: input.allowForEveryone ?? false,
          enableAllowList,
          allowList: enableAllowList && input.allowList ? input.allowList : [],
          organizationId,
          dataRoomId: input.dataRoomId || null,
        })
        .returning({
          id: ViewerGroup.id,
          name: ViewerGroup.name,
          description: ViewerGroup.description,
          dataRoomId: ViewerGroup.dataRoomId,
          organizationId: ViewerGroup.organizationId,
          allowForEveryone: ViewerGroup.allowForEveryone,
          allowList: ViewerGroup.allowList,
          enableAllowList: ViewerGroup.enableAllowList,
          archivedAt: ViewerGroup.archivedAt,
          createdAt: ViewerGroup.createdAt,
          updatedAt: ViewerGroup.updatedAt,
        });
      if (!group) {
        return { ok: false, error: "failed" } as const;
      }
      const dispatch = await buildObjectDispatch({
        tx,
        organizationId,
        object: "group",
        action: "created",
        subject: {
          kind: "group",
          id: group.id,
          name: group.name,
          description: group.description,
          dataRoomId: group.dataRoomId,
          allowForEveryone: group.allowForEveryone,
        },
        userId: context?.userId,
      });
      return { ok: true, data: { group, dispatch } } as const;
    } catch (error) {
      if (isUniqueViolation(error)) {
        return { ok: false, error: "conflict" } as const;
      }
      throw error;
    }
  });
}
export interface UpdateGroupInput {
  groupId: string;
  name?: string | undefined;
  description?: string | null | undefined;
  allowForEveryone?: boolean | undefined;
  /** Full replacement list when provided (removals included). */
  allowList?: string[] | undefined;
}
export async function updateGroupCore(
  organizationId: string,
  input: UpdateGroupInput,
  context?: {
    userId?: string | null | undefined;
    ifMatch?: number | null | undefined;
  },
): Promise<
  GroupOutcome<{
    group: GroupRecord;
    auditChanged: boolean;
    dispatch: Dispatch | null;
  }>
> {
  return db.transaction(async (tx) => {
    await claimRowVersion(
      tx,
      VERSIONED.group,
      input.groupId,
      organizationId,
      context?.ifMatch,
    );
    const locked = await tx
      .select({
        id: ViewerGroup.id,
        name: ViewerGroup.name,
        description: ViewerGroup.description,
        dataRoomId: ViewerGroup.dataRoomId,
        allowForEveryone: ViewerGroup.allowForEveryone,
        allowList: ViewerGroup.allowList,
        archivedAt: ViewerGroup.archivedAt,
      })
      .from(ViewerGroup)
      .where(
        andAll(
          eq(ViewerGroup.id, input.groupId),
          eq(ViewerGroup.organizationId, organizationId),
        ),
      )
      .for("update")
      .limit(1);
    const existingGroup = locked[0];
    if (!existingGroup) {
      return { ok: false, error: "not_found" } as const;
    }
    if (existingGroup.archivedAt) {
      return { ok: false, error: "archived" } as const;
    }
    if (input.name !== undefined && input.name !== existingGroup.name) {
      await advisoryXactLock(
        tx,
        groupNameLockKey(organizationId, existingGroup.dataRoomId, input.name),
      );
      const conflictingGroup = await tx.query.ViewerGroup.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.organizationId, organizationId),
              existingGroup.dataRoomId
                ? eq(t.dataRoomId, existingGroup.dataRoomId)
                : isNull(t.dataRoomId),
              isNull(t.archivedAt),
              ilike(t.name, escapeLikePattern(defined(input.name))),
              ne(t.id, input.groupId),
            ),
        },
      });
      if (conflictingGroup) {
        return { ok: false, error: "conflict" } as const;
      }
    }
    const auditChanged =
      (input.name !== undefined && input.name !== existingGroup.name) ||
      (input.description !== undefined &&
        (input.description || null) !== existingGroup.description) ||
      (input.allowForEveryone !== undefined &&
        input.allowForEveryone !== existingGroup.allowForEveryone) ||
      (input.allowList !== undefined &&
        [...input.allowList].toSorted().join("\0") !==
          [...(existingGroup.allowList ?? [])].toSorted().join("\0"));
    try {
      const [group] = await tx
        .update(ViewerGroup)
        .set({
          ...(input.name && { name: input.name }),
          ...(input.description !== undefined && {
            description: input.description || null,
          }),
          ...(input.allowForEveryone !== undefined && {
            allowForEveryone: input.allowForEveryone,
          }),
          ...(input.allowList !== undefined && {
            allowList: input.allowList,
            enableAllowList: input.allowList.length > 0,
          }),
          updatedAt: new Date(),
        })
        .where(eq(ViewerGroup.id, input.groupId))
        .returning({
          id: ViewerGroup.id,
          name: ViewerGroup.name,
          description: ViewerGroup.description,
          dataRoomId: ViewerGroup.dataRoomId,
          organizationId: ViewerGroup.organizationId,
          allowForEveryone: ViewerGroup.allowForEveryone,
          allowList: ViewerGroup.allowList,
          enableAllowList: ViewerGroup.enableAllowList,
          archivedAt: ViewerGroup.archivedAt,
          createdAt: ViewerGroup.createdAt,
          updatedAt: ViewerGroup.updatedAt,
        });
      if (!group) {
        return { ok: false, error: "not_found" } as const;
      }
      // Allow-list replace revokes members whose email matched the OLD list
      // and no longer matches the new one (the gate grants on membership).
      // No manual/auto marker: re-add a matching manual member if needed.
      if (input.allowList !== undefined) {
        const nextAllowList = input.allowList;
        const previousAllowList = existingGroup.allowList ?? [];
        const memberships = await tx.query.ViewerGroupMembership.findMany({
          columns: { id: true },
          where: { groupId: input.groupId },
          with: { Viewer: { columns: { email: true } } },
        });
        const revokedIds = memberships
          .filter(
            (m) =>
              previousAllowList.some((entry) =>
                isEmailMatched(m.Viewer.email, entry),
              ) &&
              !nextAllowList.some((entry) =>
                isEmailMatched(m.Viewer.email, entry),
              ),
          )
          .map((m) => m.id);
        if (revokedIds.length > 0) {
          await tx
            .delete(ViewerGroupMembership)
            .where(inArray(ViewerGroupMembership.id, revokedIds));
        }
      }
      const updatedFields: string[] = [];
      if (existingGroup.name !== group.name) updatedFields.push("name");
      if ((existingGroup.description ?? null) !== (group.description ?? null)) {
        updatedFields.push("description");
      }
      if (existingGroup.allowForEveryone !== group.allowForEveryone) {
        updatedFields.push("allowForEveryone");
      }
      if (
        [...(existingGroup.allowList ?? [])].toSorted().join("\0") !==
        [...(group.allowList ?? [])].toSorted().join("\0")
      ) {
        updatedFields.push("allowList");
      }
      // Gate-relevant fields changed: bust cached link payloads like delete.
      const groupLinks = await tx.query.Link.findMany({
        columns: { id: true },
        where: { groupId: input.groupId, organizationId },
      });
      await revalidateLinks(
        tx,
        groupLinks.map((link) => link.id),
      );
      const dispatch =
        updatedFields.length === 0
          ? null
          : await buildObjectDispatch({
              tx,
              organizationId,
              object: "group",
              action: "updated",
              subject: {
                kind: "group",
                id: group.id,
                name: group.name,
                description: group.description,
                dataRoomId: group.dataRoomId,
                allowForEveryone: group.allowForEveryone,
              },
              userId: context?.userId,
              updatedFields,
            });
      return {
        ok: true,
        data: { group, auditChanged, dispatch },
      } as const;
    } catch (error) {
      if (isUniqueViolation(error)) {
        return { ok: false, error: "conflict" } as const;
      }
      throw error;
    }
  });
}
export async function archiveGroupCore(
  organizationId: string,
  groupId: string,
  context?: {
    userId?: string | null | undefined;
    ifMatch?: number | null | undefined;
  },
): Promise<
  GroupOutcome<{
    group: GroupRef;
    archived: true;
    changed: boolean;
    dispatch: Dispatch | null;
  }>
> {
  return db.transaction(async (tx) => {
    await claimRowVersion(
      tx,
      VERSIONED.group,
      groupId,
      organizationId,
      context?.ifMatch,
    );
    const [group] = await tx
      .select({
        id: ViewerGroup.id,
        name: ViewerGroup.name,
        description: ViewerGroup.description,
        dataRoomId: ViewerGroup.dataRoomId,
        allowForEveryone: ViewerGroup.allowForEveryone,
        archivedAt: ViewerGroup.archivedAt,
      })
      .from(ViewerGroup)
      .where(
        andAll(
          eq(ViewerGroup.id, groupId),
          eq(ViewerGroup.organizationId, organizationId),
        ),
      )
      .for("update")
      .limit(1);
    if (!group) {
      return { ok: false, error: "not_found" } as const;
    }
    if (group.archivedAt) {
      return {
        ok: true,
        data: { group, archived: true, changed: false, dispatch: null },
      } as const;
    }
    await tx
      .update(ViewerGroup)
      .set({ archivedAt: new Date(), updatedAt: new Date() })
      .where(eq(ViewerGroup.id, groupId));
    const archivedGroupLinks = await tx.query.Link.findMany({
      columns: { id: true },
      where: { groupId, organizationId },
    });
    await revalidateLinks(
      tx,
      archivedGroupLinks.map((link) => link.id),
    );
    const dispatch = await buildObjectDispatch({
      tx,
      organizationId,
      object: "group",
      action: "archived",
      subject: {
        kind: "group",
        id: group.id,
        name: group.name,
        description: group.description,
        dataRoomId: group.dataRoomId,
        allowForEveryone: group.allowForEveryone,
      },
      userId: context?.userId,
    });
    return {
      ok: true,
      data: { group, archived: true, changed: true, dispatch },
    } as const;
  });
}
export async function unarchiveGroupCore(
  organizationId: string,
  groupId: string,
  context?: {
    userId?: string | null | undefined;
    ifMatch?: number | null | undefined;
  },
): Promise<
  GroupOutcome<{
    group: GroupRef;
    archived: false;
    changed: boolean;
    dispatch: Dispatch | null;
  }>
> {
  return db.transaction(async (tx) => {
    await claimRowVersion(
      tx,
      VERSIONED.group,
      groupId,
      organizationId,
      context?.ifMatch,
    );
    const [group] = await tx
      .select({
        id: ViewerGroup.id,
        name: ViewerGroup.name,
        description: ViewerGroup.description,
        dataRoomId: ViewerGroup.dataRoomId,
        allowForEveryone: ViewerGroup.allowForEveryone,
        archivedAt: ViewerGroup.archivedAt,
      })
      .from(ViewerGroup)
      .where(
        andAll(
          eq(ViewerGroup.id, groupId),
          eq(ViewerGroup.organizationId, organizationId),
        ),
      )
      .for("update")
      .limit(1);
    if (!group) {
      return { ok: false, error: "not_found" } as const;
    }
    if (!group.archivedAt) {
      return {
        ok: true,
        data: { group, archived: false, changed: false, dispatch: null },
      } as const;
    }
    await advisoryXactLock(
      tx,
      groupNameLockKey(organizationId, group.dataRoomId, group.name),
    );
    const conflictingGroup = await tx.query.ViewerGroup.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, organizationId),
            group.dataRoomId
              ? eq(t.dataRoomId, group.dataRoomId)
              : isNull(t.dataRoomId),
            isNull(t.archivedAt),
            ilike(t.name, escapeLikePattern(group.name)),
            ne(t.id, groupId),
          ),
      },
    });
    if (conflictingGroup) {
      return { ok: false, error: "conflict" } as const;
    }
    try {
      await tx
        .update(ViewerGroup)
        .set({ archivedAt: null, updatedAt: new Date() })
        .where(eq(ViewerGroup.id, groupId));
    } catch (error) {
      if (isUniqueViolation(error)) {
        return { ok: false, error: "conflict" } as const;
      }
      throw error;
    }
    const unarchivedGroupLinks = await tx.query.Link.findMany({
      columns: { id: true },
      where: { groupId, organizationId },
    });
    await revalidateLinks(
      tx,
      unarchivedGroupLinks.map((link) => link.id),
    );
    const dispatch = await buildObjectDispatch({
      tx,
      organizationId,
      object: "group",
      action: "unarchived",
      subject: {
        kind: "group",
        id: group.id,
        name: group.name,
        description: group.description,
        dataRoomId: group.dataRoomId,
        allowForEveryone: group.allowForEveryone,
      },
      userId: context?.userId,
    });
    return {
      ok: true,
      data: { group, archived: false, changed: true, dispatch },
    } as const;
  });
}
export async function deleteGroupCore(
  organizationId: string,
  groupId: string,
  context?: {
    userId?: string | null | undefined;
    ifMatch?: number | null | undefined;
  },
): Promise<
  GroupOutcome<{
    group: GroupRef;
    deleted: true;
    dispatch: Dispatch | null;
  }>
> {
  const outcome = await db.transaction(async (tx) => {
    await claimRowVersion(
      tx,
      VERSIONED.group,
      groupId,
      organizationId,
      context?.ifMatch,
    );
    const [group] = await tx
      .select({
        id: ViewerGroup.id,
        name: ViewerGroup.name,
        description: ViewerGroup.description,
        dataRoomId: ViewerGroup.dataRoomId,
        allowForEveryone: ViewerGroup.allowForEveryone,
        archivedAt: ViewerGroup.archivedAt,
      })
      .from(ViewerGroup)
      .where(
        andAll(
          eq(ViewerGroup.id, groupId),
          eq(ViewerGroup.organizationId, organizationId),
        ),
      )
      .for("update")
      .limit(1);
    if (!group) {
      return { result: { ok: false, error: "not_found" } as const, images: [] };
    }
    if (!group.archivedAt) {
      return {
        result: { ok: false, error: "not_archived" } as const,
        images: [],
      };
    }

    const links = await tx.query.Link.findMany({
      columns: {
        id: true,
        documentId: true,
        agreementDocumentId: true,
        isArchived: true,
        watermarkConfigJson: true,
      },
      where: { groupId },
    });
    if (links.length > 0) {
      // Serialize against concurrent retarget/archive (same per-link
      // advisory lock as updateLinkCore), then re-read for the deltas.
      for (const lid of links.map((l) => l.id).toSorted()) {
        await advisoryXactLock(tx, `link:update:${organizationId}:${lid}`);
      }
      const currentLinks = await tx.query.Link.findMany({
        columns: {
          id: true,
          documentId: true,
          agreementDocumentId: true,
          isArchived: true,
        },
        where: { groupId },
      });
      const deltas = new Map<string, number>();
      for (const link of currentLinks) {
        if (link.isArchived) continue;
        if (link.documentId) {
          deltas.set(link.documentId, (deltas.get(link.documentId) ?? 0) - 1);
        }
        if (
          link.agreementDocumentId &&
          link.agreementDocumentId !== link.documentId
        ) {
          deltas.set(
            link.agreementDocumentId,
            (deltas.get(link.agreementDocumentId) ?? 0) - 1,
          );
        }
      }
      await revalidateLinks(
        tx,
        links.map((link) => link.id),
      );
      await tx.delete(Link).where(eq(Link.groupId, groupId));
      await bumpDocumentLinkCounts(tx, deltas, organizationId);
    }

    await tx.delete(ViewerGroup).where(eq(ViewerGroup.id, groupId));
    const dispatch = await buildObjectDispatch({
      tx,
      organizationId,
      object: "group",
      action: "deleted",
      subject: {
        kind: "group",
        id: group.id,
        name: group.name,
        description: group.description,
        dataRoomId: group.dataRoomId,
        allowForEveryone: group.allowForEveryone,
      },
      userId: context?.userId,
    });
    const images = links.flatMap((link) => {
      const image = (
        link.watermarkConfigJson as {
          image?: { url?: string | undefined } | undefined;
        } | null
      )?.image;
      return image?.url ? [image] : [];
    });
    return {
      result: {
        ok: true,
        data: { group, deleted: true, dispatch },
      } as const,
      images,
    };
  });

  if (outcome.result.ok) {
    await Promise.allSettled(
      outcome.images.map((image) =>
        deleteStoredWatermarkImage(image, organizationId),
      ),
    );
  }

  return outcome.result;
}
