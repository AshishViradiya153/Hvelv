import "server-only";

import { waitUntil } from "@vercel/functions";

import { db } from "@hvelv/db";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { updateLinkCore } from "@/features/links/server/core/linkCrud";
import { emit } from "@/features/notifications/server/emitters/run";
import { notifyLinkDisabled } from "@/features/notifications/server/emitters/shared/links";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { fromZodError, publicErrorMessage } from "@/lib/api/errors";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { auditLink, LINK_ACT } from "@/lib/audit/dataroomAdminAudit";
import { linkActionMessages } from "@/lib/i18n/linkActionMessages";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

import {
  archiveLinkSchema,
  renameLinkSchema,
  toggleLinkActiveSchema,
  type ArchiveLinkOptions,
  type RenameLinkOptions,
  type ToggleLinkActiveOptions,
} from "./shared";

export async function assertCanManageLink(
  context: OrgActionContext,
  link: {
    documentId: string | null;
    dataRoomId: string | null;
    fileRequestNodeId?: string | null | undefined;
  },
) {
  if (link.dataRoomId) {
    const visible = await roomVisibleToActor(link.dataRoomId, {
      userId: context.user.id,
      scope: contentScopeForRole(context.role),
    });
    if (!visible) throw new Error("Link not found");
    return;
  }
  if (!link.documentId) {
    // destination folder's links.
    return;
  }
  await assertDocumentAccess(context.organization.id, link.documentId, {
    userId: context.user.id,
    scope: contentScopeForRole(context.role),
  });
}

async function executeArchiveLink(
  context: OrgActionContext,
  params: ArchiveLinkOptions,
): Promise<ActionOutcome<void>> {
  const { linkId, organizationId, isArchived } = params;
  const translate = await serverMsgTranslator();
  const m = linkActionMessages;

  const validationResult = archiveLinkSchema.safeParse({
    linkId,
    organizationId,
    isArchived,
  });

  if (!validationResult.success) {
    const zodErrorResponse = fromZodError(validationResult.error);
    return {
      success: false,
      error: zodErrorResponse.error.message,
    };
  }

  const finalOrganizationId = context.organization.id;

  try {
    const result = await db.transaction((tx) =>
      updateLinkCore(
        tx,
        linkId,
        { isArchived },
        {
          organizationId: finalOrganizationId,
          userId: context.user.id,
          scope: contentScopeForRole(context.role),
        },
      ),
    );

    if (!result.ok) {
      return {
        success: false,
        error:
          result.error.code === "link_not_found"
            ? translate(m.linkNotFound)
            : translate(m.failedArchiveLink),
      };
    }

    if (!result.data.updatedFields) {
      return { success: true, data: undefined };
    }

    enqueueWebhooks(finalOrganizationId, result.data.dispatch);

    auditLink(
      finalOrganizationId,
      context.user,
      result.data.link,
      isArchived ? LINK_ACT.archived : LINK_ACT.unarchived,
    );

    return { success: true, data: undefined };
  } catch (error) {
    console.error("Failed to archive/unarchive link:", error);
    return {
      success: false,
      error: translate(m.failedArchiveLink),
    };
  }
}

export const archiveLink = withActionAuthAndOrg<ArchiveLinkOptions, void>(
  executeArchiveLink,
  { minRole: "member" },
);

export const toggleLinkActive = withActionAuthAndOrg<
  ToggleLinkActiveOptions,
  void
>(
  async (
    context: OrgActionContext,
    params: ToggleLinkActiveOptions,
  ): Promise<ActionOutcome<void>> => {
    const { linkId, organizationId, isActive } = params;
    const translate = await serverMsgTranslator();
    const m = linkActionMessages;

    const validationResult = toggleLinkActiveSchema.safeParse({
      linkId,
      organizationId,
      isActive,
    });

    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const finalOrganizationId = context.organization.id;

    try {
      const link = await db.query.Link.findFirst({
        columns: {
          id: true,
          name: true,
          isActive: true,
          dataRoomId: true,
          documentId: true,
          fileRequestNodeId: true,
          linkType: true,
        },
        where: { id: linkId, organizationId: finalOrganizationId },
      });

      if (!link) {
        return {
          success: false,
          error: translate(m.linkNotFound),
        };
      }
      try {
        await assertCanManageLink(context, link);
      } catch {
        return {
          success: false,
          error: translate(m.linkNotFound),
        };
      }

      if (link.isActive === isActive) {
        return {
          success: true,
          data: undefined,
        };
      }

      // Through the core: per-link lock + row-version claim + dispatch +
      // revalidation, like every other link write.
      const result = await db.transaction((tx) =>
        updateLinkCore(
          tx,
          linkId,
          { isActive },
          {
            organizationId: finalOrganizationId,
            userId: context.user.id,
            scope: contentScopeForRole(context.role),
          },
        ),
      );
      if (!result.ok) {
        if (result.error.code === "link_not_found") {
          return {
            success: false,
            error: translate(m.linkNotFound),
          };
        }
        throw new Error(`Failed to toggle link: ${result.error.code}`);
      }

      enqueueWebhooks(finalOrganizationId, result.data.dispatch);

      auditLink(
        finalOrganizationId,
        context.user,
        link,
        isActive ? LINK_ACT.activated : LINK_ACT.deactivated,
      );

      if (!isActive) {
        waitUntil(
          emit("link:disabled", () =>
            notifyLinkDisabled({
              organizationId: finalOrganizationId,
              linkId,
              action: "deactivated",
              actorUserId: context.user.id,
            }),
          ),
        );
      }

      return {
        success: true,
        data: undefined,
      };
    } catch (error) {
      console.error("Failed to toggle link active state:", error);
      return {
        success: false,
        error: publicErrorMessage(
          error,
          translate(m.failedToggleLinkActive),
          "link:toggle",
        ),
      };
    }
  },
  { minRole: "member" },
);

export const renameLink = withActionAuthAndOrg<RenameLinkOptions, void>(
  async (
    context: OrgActionContext,
    params: RenameLinkOptions,
  ): Promise<ActionOutcome<void>> => {
    const { linkId, name } = params;
    const translate = await serverMsgTranslator();
    const m = linkActionMessages;

    const validationResult = renameLinkSchema.safeParse({
      linkId,
      organizationId: params.organizationId,
      name,
    });

    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const finalOrganizationId = context.organization.id;

    try {
      const current = await db.query.Link.findFirst({
        columns: {
          id: true,
          name: true,
          documentId: true,
          dataRoomId: true,
          fileRequestNodeId: true,
        },
        where: { id: linkId, organizationId: finalOrganizationId },
      });
      if (!current) {
        return {
          success: false,
          error: translate(m.linkNotFound),
        };
      }
      try {
        await assertCanManageLink(context, current);
      } catch {
        return {
          success: false,
          error: translate(m.linkNotFound),
        };
      }
      if (current.name === name) {
        return { success: true, data: undefined };
      }

      // Through the core: per-link lock + row-version claim + dispatch +
      // revalidation, like every other link write.
      const result = await db.transaction((tx) =>
        updateLinkCore(
          tx,
          linkId,
          { name },
          {
            organizationId: finalOrganizationId,
            userId: context.user.id,
            scope: contentScopeForRole(context.role),
          },
        ),
      );
      if (!result.ok) {
        if (result.error.code === "link_not_found") {
          return {
            success: false,
            error: translate(m.linkNotFound),
          };
        }
        throw new Error(`Failed to rename link: ${result.error.code}`);
      }
      const updated = result.data.link;

      enqueueWebhooks(finalOrganizationId, result.data.dispatch);

      auditLink(
        finalOrganizationId,
        context.user,
        {
          id: updated.id,
          name: updated.name,
          dataRoomId: updated.dataRoomId,
          linkType: updated.linkType,
        },
        LINK_ACT.updated,
      );

      return {
        success: true,
        data: undefined,
      };
    } catch (error) {
      return {
        success: false,
        error: publicErrorMessage(
          error,
          translate(m.failedRenameLink),
          "Failed to rename link",
        ),
      };
    }
  },
  { minRole: "member" },
);
