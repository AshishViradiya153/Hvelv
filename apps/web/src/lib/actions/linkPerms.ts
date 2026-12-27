"use server";

import { z } from "zod";

import { db, eq, inArray } from "@hvelv/db";
import { nodePermission } from "@hvelv/db/schema";
import { linkPermissionItemSchema } from "@hvelv/shared/api/schemas/v1-writes";
import {
  dataroomIdSchema,
  documentIdSchema,
  folderIdSchema,
  linkIdSchema,
  organizationIdSchema,
} from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { roomDocumentWhere } from "@/features/datarooms/server/access/docMembershipWhere";
import {
  actionRoomActor,
  dataroomOrgAccessError,
  dataroomWritableError,
} from "@/features/datarooms/server/rooms/orgAccess";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { applyLinkPermissionDiff } from "@/features/sharing/server/permissions/applyDiff";
import { activeLinkPredicate } from "@/features/sharing/server/permissions/linkLiveness";
import {
  loadLinksNodePerms,
  lockGrantee,
  resolveTargetNodeIds,
  writeNodePermissions,
} from "@/features/sharing/server/permissions/nodePermWrite";
import {
  assertApproveEligibleLinks,
  listApproveEachLinks,
  publishPendingUpload,
} from "@/features/sharing/server/permissions/syncNewLinkPerms";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { auditLinkPerms } from "@/lib/audit/dataroomAdminAudit";
import { andAll } from "@/lib/db/sqlPredicates";
import { isUuid } from "@/lib/utils/isUuid";

const updateLinkPermissionsSchema = z.object({
  organizationId: organizationIdSchema,
  linkId: linkIdSchema,
  permissions: z
    .array(
      z.object({
        documentId: documentIdSchema.optional(),
        folderId: folderIdSchema.optional(),
        canView: z.boolean(),
        canDownload: z.boolean(),
      }),
    )
    .max(1000, "Too many permission entries")
    .superRefine((permissions, ctx) => {
      permissions.forEach((permission, index) => {
        const parsed = linkPermissionItemSchema.safeParse({
          document_id: permission.documentId,
          folder_id: permission.folderId,
          can_view: permission.canView,
          can_download: permission.canDownload,
        });
        if (!parsed.success) {
          for (const issue of parsed.error.issues) {
            ctx.addIssue({ ...issue, path: [index, ...issue.path] });
          }
        }
      });
    }),
});

interface LinkPermsUpdateOptions {
  organizationId: string;
  linkId: string;
  permissions: Array<{
    documentId?: string | undefined;
    folderId?: string | undefined;
    canView: boolean;
    canDownload: boolean;
  }>;
}

export const updateLinkPermissions = withActionAuthAndOrg<
  LinkPermsUpdateOptions,
  { updated: number }
>(
  async (
    context: OrgActionContext,
    params: LinkPermsUpdateOptions,
  ): Promise<ActionOutcome<{ updated: number }>> => {
    const validated = updateLinkPermissionsSchema.parse(params);

    const permLink = await db.query.Link.findFirst({
      columns: { id: true, dataRoomId: true },
      where: {
        id: validated.linkId,
        organizationId: context.organization.id,
        linkType: "DATAROOM_LINK",
        RAW: (t) => activeLinkPredicate(t),
      },
    });
    if (
      !permLink?.dataRoomId ||
      !(await roomVisibleToActor(permLink.dataRoomId, {
        userId: context.user.id,
        scope: contentScopeForRole(context.role),
      }))
    ) {
      return {
        success: false,
        error: "Link not found or is not a dataroom link",
      };
    }

    const result = await applyLinkPermissionDiff(
      context.organization.id,
      validated,
      context.user,
    );

    if (!result.ok) {
      if (result.error === "not_found") {
        return {
          success: false,
          error: "Link not found or is not a dataroom link",
        };
      }
      // bad_request: re-derive the message from the validation ordering
      for (const perm of validated.permissions) {
        if (!perm.documentId && !perm.folderId) {
          return {
            success: false,
            error: "Each permission must have either documentId or folderId",
          };
        }
        if (perm.documentId && perm.folderId) {
          return {
            success: false,
            error: "Permission cannot have both documentId and folderId",
          };
        }
      }
      return {
        success: false,
        error: "Each permission must have either documentId or folderId",
      };
    }

    return {
      success: true,
      data: { updated: result.data.updated },
    };
  },
  { minRole: "admin" },
);

const clearLinkPermissionsSchema = z.object({
  organizationId: organizationIdSchema,
  linkId: linkIdSchema,
});

interface ClearLinkPermsOptions {
  organizationId: string;
  linkId: string;
}

export const clearLinkPermissions = withActionAuthAndOrg<
  ClearLinkPermsOptions,
  { deleted: number }
>(
  async (
    context: OrgActionContext,
    params: ClearLinkPermsOptions,
  ): Promise<ActionOutcome<{ deleted: number }>> => {
    const validated = clearLinkPermissionsSchema.parse(params);

    const organizationId = context.organization.id;

    const link = await db.query.Link.findFirst({
      columns: {
        id: true,
        name: true,
        dataRoomId: true,
      },
      where: {
        id: validated.linkId,
        organizationId,
        linkType: "DATAROOM_LINK",
        RAW: (t) => activeLinkPredicate(t),
      },
    });

    if (
      !link?.dataRoomId ||
      !(await roomVisibleToActor(link.dataRoomId, {
        userId: context.user.id,
        scope: contentScopeForRole(context.role),
      }))
    ) {
      return {
        success: false,
        error: "Link not found or is not a dataroom link",
      };
    }

    const auditedLink = {
      id: link.id,
      name: link.name,
      dataRoomId: link.dataRoomId,
    };

    const deletedRows = await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, auditedLink.dataRoomId, organizationId);
      await lockGrantee(tx, {
        ownerType: "LINK",
        linkId: validated.linkId,
      });
      // A reset drops this link's choices, not a visitor upload's pending hide.
      return tx
        .delete(nodePermission)
        .where(
          andAll(
            eq(nodePermission.linkId, validated.linkId),
            eq(nodePermission.ownerType, "LINK"),
            eq(nodePermission.pendingReview, false),
          ),
        )
        .returning({ id: nodePermission.id });
    });

    if (deletedRows.length > 0) {
      await auditLinkPerms(organizationId, context.user, auditedLink, {
        changeCount: deletedRows.length,
        documentCount: 0,
        folderCount: 0,
        reset: true,
      });
    }

    return {
      success: true,
      data: { deleted: deletedRows.length },
    };
  },
  { minRole: "admin" },
);

async function validateRoomDocsInOrg(params: {
  organizationId: string;
  dataRoomId: string;
  documentIds: string[];
}): Promise<ActionOutcome<void>> {
  const unique = [...new Set(params.documentIds)];
  if (unique.length === 0) {
    return { success: true, data: undefined };
  }
  const docs = await db.query.document.findMany({
    columns: { id: true },
    where: {
      RAW: (t) =>
        roomDocumentWhere(unique, params.organizationId, params.dataRoomId, t),
    },
  });
  if (docs.length !== unique.length) {
    return {
      success: false,
      error: "Dataroom not found or one or more documents are invalid",
    };
  }
  return { success: true, data: undefined };
}

const approveNewFileLinksSchema = z.object({
  organizationId: organizationIdSchema,
  dataRoomId: dataroomIdSchema,
  documentIds: z.array(z.string().min(1)).min(1),
});

interface ApprovePromptLinksOptions {
  organizationId: string;
  dataRoomId: string;
  documentIds: string[];
}

export const listApproveLinks = withActionAuthAndOrg<
  ApprovePromptLinksOptions,
  { links: Array<{ id: string; name: string | null }> }
>(
  async (
    context: OrgActionContext,
    params: ApprovePromptLinksOptions,
  ): Promise<
    ActionOutcome<{ links: Array<{ id: string; name: string | null }> }>
  > => {
    const validated = approveNewFileLinksSchema.parse(params);
    const organizationId = context.organization.id;

    const roomError = await dataroomOrgAccessError(
      validated.dataRoomId,
      organizationId,
      actionRoomActor(context),
    );
    if (roomError) return { success: false, error: roomError };

    const gate = await validateRoomDocsInOrg({
      organizationId,
      dataRoomId: validated.dataRoomId,
      documentIds: validated.documentIds,
    });
    if (!gate.success) {
      return { success: false, error: gate.error };
    }

    const links = await listApproveEachLinks({
      dataRoomId: validated.dataRoomId,
    });

    return { success: true, data: { links } };
  },
  { minRole: "admin" },
);

const approveLinkApprovalSchema = z.object({
  linkId: linkIdSchema,
  canView: z.boolean(),
  canDownload: z.boolean(),
});

type ApproveEachLinkApproval = z.infer<typeof approveLinkApprovalSchema>;

const applyApprovePermsSchema = z
  .object({
    organizationId: organizationIdSchema,
    dataRoomId: dataroomIdSchema,
    items: z
      .array(
        z.object({
          documentId: documentIdSchema,
          approvals: z.array(approveLinkApprovalSchema).min(1).max(100),
        }),
      )
      .min(1)
      .max(500),
  })
  .superRefine((value, ctx) => {
    const ids = value.items.map((i) => i.documentId);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({
        code: "custom",
        message: "Duplicate documentId in batch",
      });
    }
  });

interface ApproveLinkPermsOptions {
  organizationId: string;
  dataRoomId: string;
  items: Array<{ documentId: string; approvals: ApproveEachLinkApproval[] }>;
}

async function applyApprovePermsBatch(
  context: OrgActionContext,
  dataRoomId: string,
  items: Array<{ documentId: string; approvals: ApproveEachLinkApproval[] }>,
): Promise<ActionOutcome<{ updated: number }>> {
  const organizationId = context.organization.id;

  if (
    !(await roomVisibleToActor(dataRoomId, {
      userId: context.user.id,
      scope: contentScopeForRole(context.role),
    }))
  ) {
    return { success: false, error: "Data room not found" };
  }

  const documentIds = items.map((i) => i.documentId);
  const gate = await validateRoomDocsInOrg({
    organizationId,
    dataRoomId,
    documentIds,
  });
  if (!gate.success) {
    return { success: false, error: gate.error };
  }

  const linkIds = Array.from(
    new Set(items.flatMap((i) => i.approvals.map((a) => a.linkId))),
  );
  const linkEligibility = await assertApproveEligibleLinks({
    organizationId,
    dataRoomId,
    linkIds,
  });
  if (!linkEligibility.ok) {
    return { success: false, error: linkEligibility.error };
  }

  const expectedLinkIdSet = new Set(linkIds);
  for (const item of items) {
    const rowLinkIds = new Set(item.approvals.map((a) => a.linkId));
    if (
      rowLinkIds.size !== expectedLinkIdSet.size ||
      ![...expectedLinkIdSet].every((id) => rowLinkIds.has(id))
    ) {
      return {
        success: false,
        error: "Each file must include permissions for every link",
      };
    }
  }

  let updated = 0;
  const perLinkDocs = new Map<string, number>();
  await db.transaction(async (tx) => {
    await lockWritableRoomTx(tx, dataRoomId, organizationId);
    for (const linkId of [...linkIds].sort()) {
      await lockGrantee(tx, { ownerType: "LINK", linkId });
    }
    const nodeIdsByDoc = await resolveTargetNodeIds(
      tx,
      dataRoomId,
      documentIds.map((documentId) => ({ documentId })),
    );
    const allNodeIds = [...new Set([...nodeIdsByDoc.values()].flat())];

    const existingByLinkAndNode = await loadLinksNodePerms(
      tx,
      linkIds,
      allNodeIds,
    );

    const creates: Array<{
      linkId: string;
      nodeIds: string[];
      canView: boolean;
      canDownload: boolean;
    }> = [];
    for (const item of items) {
      const nodeIds = nodeIdsByDoc.get(`doc:${item.documentId}`) ?? [];
      if (nodeIds.length === 0) continue;
      for (const a of item.approvals) {
        const data = {
          canView: a.canView,
          canDownload: a.canView ? a.canDownload : false,
        };
        const complete = nodeIds.every((id) => {
          const row = existingByLinkAndNode.get(a.linkId)?.get(id);
          return (
            row !== undefined &&
            row.canView === data.canView &&
            row.canDownload === data.canDownload
          );
        });
        if (complete) continue;
        creates.push({
          linkId: a.linkId,
          nodeIds,
          ...data,
        });
      }
    }

    for (const c of creates) {
      await writeNodePermissions(tx, { ownerType: "LINK", linkId: c.linkId }, [
        { nodeIds: c.nodeIds, canView: c.canView, canDownload: c.canDownload },
      ]);
      updated += 1;
      perLinkDocs.set(c.linkId, (perLinkDocs.get(c.linkId) ?? 0) + 1);
    }
  });

  if (perLinkDocs.size > 0) {
    const links = await db.query.Link.findMany({
      columns: { id: true, name: true, dataRoomId: true },
      where: {
        RAW: (t) =>
          andAll(
            inArray(t.id, [...perLinkDocs.keys()]),
            eq(t.organizationId, organizationId),
            eq(t.dataRoomId, dataRoomId),
          ),
      },
    });

    for (const link of links) {
      const roomId = link.dataRoomId;
      if (!roomId) continue;
      const nDoc = perLinkDocs.get(link.id) ?? 0;
      if (nDoc === 0) continue;

      await auditLinkPerms(
        organizationId,
        context.user,
        { id: link.id, name: link.name, dataRoomId: roomId },
        {
          changeCount: nDoc,
          documentCount: nDoc,
          folderCount: 0,
        },
      );
    }
  }

  return { success: true, data: { updated } };
}

export const applyApprovePerms = withActionAuthAndOrg<
  ApproveLinkPermsOptions,
  { updated: number }
>(
  async (
    context: OrgActionContext,
    params: ApproveLinkPermsOptions,
  ): Promise<ActionOutcome<{ updated: number }>> => {
    const validated = applyApprovePermsSchema.parse(params);
    return applyApprovePermsBatch(
      context,
      validated.dataRoomId,
      validated.items,
    );
  },
  { minRole: "admin" },
);

const shareVisitorUploadSchema = z.object({
  organizationId: organizationIdSchema,
  dataRoomId: dataroomIdSchema.refine(isUuid),
  documentId: documentIdSchema.refine(isUuid),
});

interface ShareVisitorUploadOptions {
  organizationId: string;
  dataRoomId: string;
  documentId: string;
}

/** Shares a visitor's upload with the room's links (each link's own policy
 *  then applies). A task submission is reviewed in its task instead. */
export const shareVisitorUpload = withActionAuthAndOrg<
  ShareVisitorUploadOptions,
  { linkCount: number }
>(
  async (
    context: OrgActionContext,
    params: ShareVisitorUploadOptions,
  ): Promise<ActionOutcome<{ linkCount: number }>> => {
    const parsed = shareVisitorUploadSchema.safeParse(params);
    if (!parsed.success) {
      return { success: false, error: "Document not found" };
    }
    const { dataRoomId, documentId } = parsed.data;
    const organizationId = context.organization.id;

    const roomError = await dataroomWritableError(
      dataRoomId,
      organizationId,
      actionRoomActor(context),
    );
    if (roomError) return { success: false, error: roomError };
    const placed = await validateRoomDocsInOrg({
      organizationId,
      dataRoomId,
      documentIds: [documentId],
    });
    if (!placed.success) return { success: false, error: "Document not found" };

    const openSubmission = await db.query.dataRoomBoardItemSubmission.findFirst(
      {
        columns: { id: true },
        where: { dataRoomId, documentId, status: "PENDING_REVIEW" },
      },
    );
    if (openSubmission) {
      return {
        success: false,
        error: "This file is a task submission. Review it in its task.",
      };
    }

    const { linkIds } = await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataRoomId, organizationId);
      return publishPendingUpload(tx, { dataRoomId, documentId });
    });

    if (linkIds.length > 0) {
      const links = await db.query.Link.findMany({
        columns: { id: true, name: true },
        where: { id: { in: linkIds }, organizationId, dataRoomId },
      });
      await Promise.all(
        links.map((link) =>
          auditLinkPerms(
            organizationId,
            context.user,
            { id: link.id, name: link.name, dataRoomId },
            { changeCount: 1, documentCount: 1, folderCount: 0 },
          ),
        ),
      );
    }

    return { success: true, data: { linkCount: linkIds.length } };
  },
  { minRole: "admin" },
);
