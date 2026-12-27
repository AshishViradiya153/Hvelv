import "server-only";

import { nanoid } from "nanoid";

import { db } from "@hvelv/db";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { isAdmin } from "@/features/auth/shared/roles";
import { actionRoomActor } from "@/features/datarooms/server/rooms/orgAccess";
import { duplicateLinkCore } from "@/features/links/server/core/linkCrud";
import { buildLinkDispatch } from "@/features/links/server/core/linkDispatch";
import { linkCarriesProtection } from "@/features/links/server/links.service";
import { publicErrorMessage } from "@/lib/api/errors";
import { auditLink, LINK_ACT } from "@/lib/audit/dataroomAdminAudit";
import { linkActionMessages } from "@/lib/i18n/linkActionMessages";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

import { assertCanManageLink } from "./linkManageLifecycle";
import { type DuplicateLinkOptions } from "./shared";

export const duplicateLink = withActionAuthAndOrg<
  DuplicateLinkOptions,
  { id: string; name: string | null }
>(
  async (
    context: OrgActionContext,
    params: DuplicateLinkOptions,
  ): Promise<ActionOutcome<{ id: string; name: string | null }>> => {
    const { linkId } = params;
    const translate = await serverMsgTranslator();
    const m = linkActionMessages;

    const finalOrganizationId = context.organization.id;

    try {
      const originalLink = await db.query.Link.findFirst({
        where: { id: linkId, organizationId: finalOrganizationId },
        with: {
          LinkTags: {
            columns: {
              tagId: true,
            },
          },
          CustomFields: {
            orderBy: { orderIndex: "asc" },
          },
        },
      });

      if (!originalLink) {
        return {
          success: false,
          error: translate(m.linkNotFound),
        };
      }
      try {
        await assertCanManageLink(context, originalLink);
      } catch {
        return {
          success: false,
          error: translate(m.linkNotFound),
        };
      }

      if (linkCarriesProtection(originalLink) && !isAdmin(context.role)) {
        return {
          success: false,
          error: "You do not have permission to duplicate a protected link.",
        };
      }
      if (originalLink.isArchived || !originalLink.isActive) {
        return {
          success: false,
          error:
            "You do not have permission to reactivate this link by duplicating it.",
        };
      }

      const newName = originalLink.name ? `${originalLink.name} (copy)` : null;

      const newKey =
        originalLink.linkType === "FILE_REQUEST_LINK" || originalLink.domainId
          ? nanoid(10).toLowerCase()
          : null;

      const duplicateResult = await db.transaction(async (tx) => {
        const link = await duplicateLinkCore(
          tx,
          {
            ...originalLink,
            tags: originalLink.LinkTags,
            customFields: originalLink.CustomFields.map((field) => ({
              type: field.type,
              identifier: field.identifier,
              label: field.label,
              placeholder: field.placeholder,
              required: field.required,
              options: field.options ?? [],
            })),
          },
          finalOrganizationId,
          actionRoomActor(context),
          {
            name: newName,
            key: newKey,
          },
        );

        const dupDispatch = await buildLinkDispatch({
          tx,
          organizationId: finalOrganizationId,
          action: "duplicated",
          link,
          userId: context.user.id,
        });

        return { link, dupDispatch };
      });

      enqueueWebhooks(finalOrganizationId, duplicateResult.dupDispatch);

      const duplicatedLink = duplicateResult.link;

      auditLink(
        finalOrganizationId,
        context.user,
        duplicatedLink,
        LINK_ACT.created,
      );

      return {
        success: true,
        data: {
          id: duplicatedLink.id,
          name: duplicatedLink.name,
        },
      };
    } catch (error) {
      console.error("Failed to duplicate link:", error);
      return {
        success: false,
        error: publicErrorMessage(
          error,
          translate(m.failedDuplicateLink),
          "link:duplicate",
        ),
      };
    }
  },
  { minRole: "member" },
);
