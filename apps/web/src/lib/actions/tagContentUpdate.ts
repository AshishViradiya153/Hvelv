import "server-only";

import { db, eq, isNull } from "@hvelv/db";
import { dataRoom, node, nodeTag, Viewer, ViewerGroup } from "@hvelv/db/schema";

import { contentScopeForRole } from "@/features/auth";
import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { getViewer } from "@/features/content/server/queries/viewers/viewer";
import {
  actionRoomActor,
  dataroomWritableError,
  lockRoomWritableErrorTx,
} from "@/features/datarooms/server/rooms/orgAccess";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { isForeignKeyViolation } from "@/lib/db/pgDriverError";
import { andAll } from "@/lib/db/sqlPredicates";

import {
  assertTagsStillExistTx,
  findOrgLink,
  folderTagSpaceFilter,
  isPersonalFolderDenied,
  resolveDocumentTagPlacement,
  roomNodeBelongsToOrgFilter,
  setLinkTagIds,
} from "./tagContentShared";
import {
  InvalidTagSelectionError,
  updateContentTagsSchema,
  type ContentTagsUpdateOptions,
} from "./tagShared";

async function applyContentTagsUpdate(
  context: OrgActionContext,
  params: ContentTagsUpdateOptions,
): Promise<ActionOutcome<void>> {
  const validated = updateContentTagsSchema.parse(params);
  const organizationId = context.organization.id;

  const uniqueTagIds = [...new Set(validated.tagIds)];

  if (validated.contentType === "document") {
    await assertDocumentAccess(organizationId, validated.id, {
      userId: context.user.id,
      scope: contentScopeForRole(context.role),
    });
    const placement = await resolveDocumentTagPlacement({
      organizationId,
      documentId: validated.id,
      dataRoomId: validated.dataRoomId,
      nodeId: validated.nodeId,
      actorUserId: context.user.id,
    });
    if (!placement) {
      return { success: false, error: "Document not found" };
    }
    // Assignment follows the permission of the tagged thing, not taxonomy
    // admin: room placements are dataroom content, the rest is library.
    if (placement.dataRoomId) {
      const denied = await dataroomWritableError(
        placement.dataRoomId,
        organizationId,
        actionRoomActor(context),
      );
      if (denied) return { success: false, error: denied };
    }
    const txResult = await db.transaction(async (tx) => {
      // Room before node/tag: every room mutation locks the room first.
      if (placement.dataRoomId) {
        const denied = await lockRoomWritableErrorTx(
          tx,
          placement.dataRoomId,
          organizationId,
          actionRoomActor(context),
        );
        if (denied) return { changed: false as const, denied };
      }
      await assertTagsStillExistTx(tx, organizationId, uniqueTagIds);
      // Lock + revalidate: the placement may have moved/trashed since resolve.
      const [locked] = await tx
        .select({
          spaceType: node.spaceType,
          ownerId: node.ownerId,
          status: node.status,
          dataRoomId: node.dataRoomId,
          documentId: node.documentId,
        })
        .from(node)
        .where(eq(node.id, placement.id))
        .for("update");
      if (
        !locked ||
        locked.status !== "active" ||
        locked.documentId !== validated.id
      ) {
        return { changed: true as const };
      }
      if (placement.dataRoomId) {
        if (
          locked.spaceType !== "DATAROOM" ||
          locked.dataRoomId !== placement.dataRoomId
        ) {
          return { changed: true as const };
        }
      } else if (locked.spaceType === "PERSONAL") {
        if (locked.ownerId !== context.user.id) {
          return { changed: true as const };
        }
      } else if (locked.spaceType !== "LIBRARY") {
        return { changed: true as const };
      }
      await tx.delete(nodeTag).where(eq(nodeTag.nodeId, placement.id));
      if (uniqueTagIds.length > 0) {
        await tx
          .insert(nodeTag)
          .values(
            uniqueTagIds.map((tagId) => ({ nodeId: placement.id, tagId })),
          );
      }
      return { changed: false as const };
    });
    if ("denied" in txResult) {
      return { success: false, error: txResult.denied };
    }
    if (txResult.changed) {
      return { success: false, error: "Document not found" };
    }
    return { success: true, data: undefined };
  }

  if (validated.contentType === "folder") {
    const folderGate = await db.query.node.findFirst({
      columns: { id: true, ownerId: true, spaceType: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, validated.id),
            eq(t.organizationId, organizationId),
            folderTagSpaceFilter(t),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
    });
    if (!folderGate || isPersonalFolderDenied(folderGate, context.user.id)) {
      return { success: false, error: "Folder not found" };
    }
    const folderMissing = await db.transaction(async (tx) => {
      await assertTagsStillExistTx(tx, organizationId, uniqueTagIds);
      const [nodeRow] = await tx
        .select({
          ownerId: node.ownerId,
          spaceType: node.spaceType,
          status: node.status,
        })
        .from(node)
        .where(
          andAll(
            eq(node.id, validated.id),
            eq(node.organizationId, organizationId),
            folderTagSpaceFilter(node),
            eq(node.nodeType, "FOLDER"),
            eq(node.status, "active"),
          ),
        )
        .for("update");
      if (!nodeRow || isPersonalFolderDenied(nodeRow, context.user.id)) {
        return true;
      }
      await tx.delete(nodeTag).where(eq(nodeTag.nodeId, validated.id));
      if (uniqueTagIds.length > 0) {
        await tx
          .insert(nodeTag)
          .values(
            uniqueTagIds.map((tagId) => ({ nodeId: validated.id, tagId })),
          );
      }
      return false;
    });
    if (folderMissing) {
      return { success: false, error: "Folder not found" };
    }
    return { success: true, data: undefined };
  }

  if (validated.contentType === "dataroomFolder") {
    const folderRow = await db.query.node.findFirst({
      columns: { id: true, dataRoomId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, validated.id),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
            roomNodeBelongsToOrgFilter(organizationId, t),
          ),
      },
    });
    if (!folderRow) {
      return { success: false, error: "Data room folder not found" };
    }
    const denied = await dataroomWritableError(
      folderRow.dataRoomId,
      organizationId,
      actionRoomActor(context),
    );
    if (denied) return { success: false, error: denied };
    let deniedInTx: string | undefined;
    const folderMissing = await db.transaction(async (tx) => {
      // Room before node/tag: every room mutation locks the room first.
      if (folderRow.dataRoomId) {
        deniedInTx =
          (await lockRoomWritableErrorTx(
            tx,
            folderRow.dataRoomId,
            organizationId,
            actionRoomActor(context),
          )) ?? undefined;
        if (deniedInTx) return true;
      }
      await assertTagsStillExistTx(tx, organizationId, uniqueTagIds);
      const [locked] = await tx
        .select({
          status: node.status,
          nodeType: node.nodeType,
          spaceType: node.spaceType,
          dataRoomId: node.dataRoomId,
        })
        .from(node)
        .where(eq(node.id, validated.id))
        .for("update");
      if (
        !locked ||
        locked.status !== "active" ||
        locked.nodeType !== "FOLDER" ||
        locked.spaceType !== "DATAROOM" ||
        locked.dataRoomId !== folderRow.dataRoomId
      ) {
        return true;
      }
      await tx.delete(nodeTag).where(eq(nodeTag.nodeId, validated.id));
      if (uniqueTagIds.length > 0) {
        await tx
          .insert(nodeTag)
          .values(
            uniqueTagIds.map((tagId) => ({ nodeId: validated.id, tagId })),
          );
      }
      return false;
    });
    if (deniedInTx) {
      return { success: false, error: deniedInTx };
    }
    if (folderMissing) {
      return { success: false, error: "Data room folder not found" };
    }
    return { success: true, data: undefined };
  }

  if (validated.contentType === "dataroom") {
    const denied = await dataroomWritableError(
      validated.id,
      organizationId,
      actionRoomActor(context),
    );
    if (denied) return { success: false, error: denied };
    const result = await db.transaction(async (tx) => {
      const deniedInTx = await lockRoomWritableErrorTx(
        tx,
        validated.id,
        organizationId,
        actionRoomActor(context),
      );
      if (deniedInTx) return { denied: deniedInTx };
      await assertTagsStillExistTx(tx, organizationId, uniqueTagIds);
      const [updated] = await tx
        .update(dataRoom)
        .set({ tags: uniqueTagIds, updatedAt: new Date() })
        .where(
          andAll(
            eq(dataRoom.id, validated.id),
            eq(dataRoom.organizationId, organizationId),
          ),
        )
        .returning({ id: dataRoom.id });
      return { updated };
    });
    if ("denied" in result) {
      return { success: false, error: result.denied };
    }
    if (!result.updated) {
      return { success: false, error: "Data room not found" };
    }
    return { success: true, data: undefined };
  }

  if (validated.contentType === "link") {
    const link = await findOrgLink(validated.id, organizationId, {
      userId: context.user.id,
      scope: contentScopeForRole(context.role),
    });
    if (!link) {
      return { success: false, error: "Link not found" };
    }
    const linked = await setLinkTagIds(
      validated.id,
      organizationId,
      uniqueTagIds,
      {
        userId: context.user.id,
        scope: contentScopeForRole(context.role),
      },
    );
    if (!linked) {
      return { success: false, error: "Link not found" };
    }
    return { success: true, data: undefined };
  }

  if (validated.contentType === "viewer") {
    // Writes require the contacts edit grant.
    if (contentScopeForRole(context.role) !== "ALL") {
      const accessible = await getViewer({
        viewerId: validated.id,
        organizationId,
        callerUserId: context.user.id,
        callerScope: contentScopeForRole(context.role),
      });
      if (!accessible) {
        return { success: false, error: "Contact not found" };
      }
    }
    const [updated] = await db.transaction(async (tx) => {
      // Entity row before tag rows: the global lock order shared with tag
      // deletion (which locks placements before deleting the Tag).
      const [locked] = await tx
        .select({ id: Viewer.id })
        .from(Viewer)
        .where(
          andAll(
            eq(Viewer.id, validated.id),
            eq(Viewer.organizationId, organizationId),
            eq(Viewer.isArchived, false),
          ),
        )
        .for("update");
      if (!locked) return [];
      await assertTagsStillExistTx(tx, organizationId, uniqueTagIds);
      return tx
        .update(Viewer)
        .set({ tags: uniqueTagIds, updatedAt: new Date() })
        .where(eq(Viewer.id, locked.id))
        .returning({ id: Viewer.id });
    });
    if (!updated) {
      return { success: false, error: "Contact not found" };
    }
    return { success: true, data: undefined };
  }

  if (validated.contentType === "group") {
    const groupScope = await db.query.ViewerGroup.findFirst({
      columns: { dataRoomId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, validated.id),
            eq(t.organizationId, organizationId),
            isNull(t.archivedAt),
          ),
      },
    });
    if (!groupScope) return { success: false, error: "Group not found" };
    if (
      groupScope.dataRoomId &&
      !(await roomVisibleToActor(groupScope.dataRoomId, {
        userId: context.user.id,
        scope: contentScopeForRole(context.role),
      }))
    ) {
      return { success: false, error: "Group not found" };
    }
    const [updated] = await db.transaction(async (tx) => {
      // Entity row before tag rows (see the viewer branch).
      const [locked] = await tx
        .select({ id: ViewerGroup.id })
        .from(ViewerGroup)
        .where(
          andAll(
            eq(ViewerGroup.id, validated.id),
            eq(ViewerGroup.organizationId, organizationId),
            isNull(ViewerGroup.archivedAt),
          ),
        )
        .for("update");
      if (!locked) return [];
      await assertTagsStillExistTx(tx, organizationId, uniqueTagIds);
      return tx
        .update(ViewerGroup)
        .set({ tags: uniqueTagIds, updatedAt: new Date() })
        .where(eq(ViewerGroup.id, locked.id))
        .returning({ id: ViewerGroup.id });
    });
    if (!updated) {
      return { success: false, error: "Group not found" };
    }
    return { success: true, data: undefined };
  }

  const dataRoomDocument = await db.query.node.findFirst({
    columns: { documentId: true, dataRoomId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, validated.id),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
          roomNodeBelongsToOrgFilter(organizationId, t),
        ),
    },
  });
  if (!dataRoomDocument) {
    return { success: false, error: "Data room document not found" };
  }
  const denied = await dataroomWritableError(
    dataRoomDocument.dataRoomId,
    organizationId,
    actionRoomActor(context),
  );
  if (denied) return { success: false, error: denied };
  let deniedInTx: string | undefined;
  const docMissing = await db.transaction(async (tx) => {
    const [locked] = await tx
      .select({
        status: node.status,
        nodeType: node.nodeType,
        spaceType: node.spaceType,
        dataRoomId: node.dataRoomId,
      })
      .from(node)
      .where(eq(node.id, validated.id))
      .for("update");
    if (
      !locked ||
      locked.status !== "active" ||
      locked.nodeType !== "DOCUMENT" ||
      locked.spaceType !== "DATAROOM" ||
      locked.dataRoomId !== dataRoomDocument.dataRoomId
    ) {
      return true;
    }
    if (!dataRoomDocument.dataRoomId) return true;
    deniedInTx =
      (await lockRoomWritableErrorTx(
        tx,
        dataRoomDocument.dataRoomId,
        organizationId,
        actionRoomActor(context),
      )) ?? undefined;
    if (deniedInTx) return true;
    // Entity (node/room) rows before tag rows: consistent with tag deletion.
    await assertTagsStillExistTx(tx, organizationId, uniqueTagIds);
    await tx.delete(nodeTag).where(eq(nodeTag.nodeId, validated.id));
    if (uniqueTagIds.length > 0) {
      await tx
        .insert(nodeTag)
        .values(uniqueTagIds.map((tagId) => ({ nodeId: validated.id, tagId })));
    }
    return false;
  });
  if (deniedInTx) {
    return { success: false, error: deniedInTx };
  }
  if (docMissing) {
    return { success: false, error: "Data room document not found" };
  }
  return { success: true, data: undefined };
}

export const updateContentTags = withActionAuthAndOrg<
  ContentTagsUpdateOptions,
  void
>(
  async (
    context: OrgActionContext,
    params: ContentTagsUpdateOptions,
  ): Promise<ActionOutcome<void>> => {
    try {
      return await applyContentTagsUpdate(context, params);
    } catch (error) {
      if (
        error instanceof InvalidTagSelectionError ||
        isForeignKeyViolation(error)
      ) {
        return {
          success: false,
          error: "Some tags are invalid for this organization",
        };
      }
      throw error;
    }
  },
  // No blanket permission: applyContentTagsUpdate gates per content type
  // (library:edit / datarooms:manage / links:edit / contacts:groups).
  {},
);
