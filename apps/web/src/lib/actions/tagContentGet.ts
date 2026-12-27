import "server-only";

import { db, eq, isNull } from "@hvelv/db";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole, isAdmin } from "@/features/auth/shared/roles";
import { getViewer } from "@/features/content/server/queries/viewers/viewer";
import {
  actionRoomActor,
  dataroomOrgAccessError,
} from "@/features/datarooms/server/rooms/orgAccess";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { andAll } from "@/lib/db/sqlPredicates";
import { parseTagIdsFromJson } from "@/lib/utils/misc/jsonMetadata";

import {
  findOrgLink,
  folderTagSpaceFilter,
  isPersonalFolderDenied,
  resolveDocumentTagPlacement,
  roomNodeBelongsToOrgFilter,
} from "./tagContentShared";
import { getContentTagsSchema, type ContentTagsOptions } from "./tagShared";

export const getContentTags = withActionAuthAndOrg<
  ContentTagsOptions,
  { tagIds: string[] }
>(
  async (
    context: OrgActionContext,
    params: ContentTagsOptions,
  ): Promise<ActionOutcome<{ tagIds: string[] }>> => {
    const validated = getContentTagsSchema.parse(params);
    const organizationId = context.organization.id;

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
      if (!placement) return { success: false, error: "Document not found" };
      if (placement.dataRoomId) {
        const denied = await dataroomOrgAccessError(
          placement.dataRoomId,
          organizationId,
          actionRoomActor(context),
        );
        if (denied) return { success: false, error: denied };
      }
      const tags = await db.query.nodeTag.findMany({
        columns: { tagId: true },
        where: { nodeId: placement.id },
      });
      return { success: true, data: { tagIds: tags.map((t) => t.tagId) } };
    }

    if (validated.contentType === "folder") {
      const nodeRow = await db.query.node.findFirst({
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
      if (!nodeRow || isPersonalFolderDenied(nodeRow, context.user.id)) {
        return { success: false, error: "Folder not found" };
      }
      const tags = await db.query.nodeTag.findMany({
        columns: { tagId: true },
        where: { nodeId: validated.id },
      });
      return { success: true, data: { tagIds: tags.map((t) => t.tagId) } };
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
      if (!folderRow)
        return { success: false, error: "Data room folder not found" };
      const denied = await dataroomOrgAccessError(
        folderRow.dataRoomId,
        organizationId,
        actionRoomActor(context),
      );
      if (denied) return { success: false, error: denied };
      const tags = await db.query.nodeTag.findMany({
        columns: { tagId: true },
        where: { nodeId: validated.id },
      });
      return { success: true, data: { tagIds: tags.map((t) => t.tagId) } };
    }

    if (validated.contentType === "dataroom") {
      const denied = await dataroomOrgAccessError(
        validated.id,
        organizationId,
        actionRoomActor(context),
      );
      if (denied) return { success: false, error: denied };
      const room = await db.query.dataRoom.findFirst({
        columns: { tags: true },
        where: { id: validated.id, organizationId },
      });
      if (!room) return { success: false, error: "Data room not found" };
      return {
        success: true,
        data: { tagIds: parseTagIdsFromJson(room.tags) },
      };
    }

    if (validated.contentType === "link") {
      // Authorize before reading the link's tags.
      const authorized = await findOrgLink(validated.id, organizationId, {
        userId: context.user.id,
        scope: contentScopeForRole(context.role),
      });
      if (!authorized) {
        return { success: false, error: "Link not found" };
      }
      const linkTags = await db.query.LinkTag.findMany({
        columns: { tagId: true },
        where: { linkId: authorized.id },
      });
      return {
        success: true,
        data: { tagIds: linkTags.map((lt) => lt.tagId) },
      };
    }

    if (validated.contentType === "group") {
      if (!isAdmin(context.role)) {
        return {
          success: false,
          error: "You do not have permission to view tags for this group",
        };
      }
      const group = await db.query.ViewerGroup.findFirst({
        columns: { tags: true, dataRoomId: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.id, validated.id),
              eq(t.organizationId, organizationId),
              isNull(t.archivedAt),
            ),
        },
      });
      if (!group) return { success: false, error: "Group not found" };
      if (
        group.dataRoomId &&
        !(await roomVisibleToActor(group.dataRoomId, {
          userId: context.user.id,
          scope: contentScopeForRole(context.role),
        }))
      ) {
        return { success: false, error: "Group not found" };
      }
      return {
        success: true,
        data: { tagIds: parseTagIdsFromJson(group.tags) },
      };
    }

    if (validated.contentType === "viewer") {
      const viewer = await db.query.Viewer.findFirst({
        columns: { tags: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.id, validated.id),
              eq(t.organizationId, organizationId),
              eq(t.isArchived, false),
            ),
        },
      });
      if (!viewer) return { success: false, error: "Contact not found" };
      if (!isAdmin(context.role)) {
        const accessible = await getViewer({
          viewerId: validated.id,
          organizationId,
          callerUserId: context.user.id,
          callerScope: contentScopeForRole(context.role),
        });
        if (!accessible) return { success: false, error: "Contact not found" };
      }
      return {
        success: true,
        data: { tagIds: parseTagIdsFromJson(viewer.tags) },
      };
    }

    const dataRoomDocument = await db.query.node.findFirst({
      columns: { id: true, dataRoomId: true },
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
    const denied = await dataroomOrgAccessError(
      dataRoomDocument.dataRoomId,
      organizationId,
      actionRoomActor(context),
    );
    if (denied) return { success: false, error: denied };
    const dataRoomTags = await db.query.nodeTag.findMany({
      columns: { tagId: true },
      where: { nodeId: dataRoomDocument.id },
    });
    return {
      success: true,
      data: { tagIds: dataRoomTags.map((t) => t.tagId) },
    };
  },
);
