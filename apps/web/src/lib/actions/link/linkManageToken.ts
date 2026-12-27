import "server-only";

import { db, putVerification } from "@hvelv/db";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { hashToken } from "@/features/auth/server/utils/signing";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { newId } from "@/features/auth/shared/utils/authUtils";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { publicErrorMessage } from "@/lib/api/errors";
import { getNodeDataRoomId, roomVisibleToActor } from "@/lib/api/roomExclusion";
import { linkActionMessages } from "@/lib/i18n/linkActionMessages";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";

import { type GeneratePreviewTokenOptions } from "./shared";

export const generatePreviewToken = withActionAuthAndOrg<
  GeneratePreviewTokenOptions,
  { token: string; expiresAt: string }
>(
  async (
    context: OrgActionContext,
    params: GeneratePreviewTokenOptions,
  ): Promise<ActionOutcome<{ token: string; expiresAt: string }>> => {
    const { linkId } = params;
    const translate = await serverMsgTranslator();
    const m = linkActionMessages;

    const finalOrganizationId = context.organization.id;

    try {
      const link = await db.query.Link.findFirst({
        columns: {
          id: true,
          organizationId: true,
          dataRoomId: true,
          documentId: true,
          fileRequestNodeId: true,
          fileRequestDataRoomNodeId: true,
        },
        where: { id: linkId, organizationId: finalOrganizationId },
      });

      if (!link) {
        return {
          success: false,
          error: translate(m.linkNotFound),
        };
      }
      if (link.documentId && !link.dataRoomId) {
        try {
          await assertDocumentAccess(finalOrganizationId, link.documentId, {
            userId: context.user.id,
            scope: contentScopeForRole(context.role),
          });
        } catch {
          return {
            success: false,
            error: translate(m.linkNotFound),
          };
        }
      }
      // destination folder's links (mirrors getLink).
      // Room collect links: destination room must be visible.
      if (
        !link.dataRoomId &&
        !link.documentId &&
        link.fileRequestDataRoomNodeId
      ) {
        const targetRoomId = await getNodeDataRoomId(
          link.fileRequestDataRoomNodeId,
        );
        if (
          targetRoomId &&
          !(await roomVisibleToActor(targetRoomId, {
            userId: context.user.id,
            scope: contentScopeForRole(context.role),
          }))
        ) {
          return {
            success: false,
            error: translate(m.linkNotFound),
          };
        }
      }
      // Excluded members must not mint a preview for the room they cannot see.
      if (
        link.dataRoomId &&
        !(await roomVisibleToActor(link.dataRoomId, {
          userId: context.user.id,
          scope: contentScopeForRole(context.role),
        }))
      ) {
        return {
          success: false,
          error: translate(m.linkNotFound),
        };
      }

      const previewToken = newId("preview");
      const hashedToken = hashToken(previewToken);

      // Absolute ms math: setHours skips/duplicates an hour on DST changes.
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      // Atomic rotate: the upsert replaces the previous token, so a crash cannot leave
      // the link without one and two requests cannot both mint a live token.
      await putVerification(db, {
        namespace: "linkPreview",
        id: `${linkId}:${context.user.id}`,
        value: hashedToken,
        expiresAt,
      });

      return {
        success: true,
        data: {
          token: previewToken,
          expiresAt: expiresAt.toISOString(),
        },
      };
    } catch (error) {
      console.error("Failed to generate preview token:", error);
      return {
        success: false,
        error: publicErrorMessage(
          error,
          translate(m.failedGeneratePreviewToken),
          "link:previewToken",
        ),
      };
    }
  },
  { minRole: "member" },
);
