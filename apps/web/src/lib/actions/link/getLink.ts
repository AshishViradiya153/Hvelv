import "server-only";

import { z } from "zod";

import { db } from "@hvelv/db";
import { linkIdSchema, organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import type { DataroomNewContentPolicy } from "@/features/datarooms/server/rooms/newContentPolicy";
import { normalizeManagePerms } from "@/features/sharing/shared/file-requests/permissions/managePerms";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { publicErrorMessage } from "@/lib/api/errors";
import { getNodeDataRoomId, roomVisibleToActor } from "@/lib/api/roomExclusion";
import { linkActionMessages } from "@/lib/i18n/linkActionMessages";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";

interface LinkDetails {
  id: string;
  name: string | null;
  description: string | null;
  documentId: string | null;
  dataRoomId: string | null;
  linkType: string;
  groupId: string | null;
  audienceType: string | null;
  emailProtected: boolean;
  emailAuthenticated: boolean;
  allowDownload: boolean | null;
  enableNotification: boolean | null;
  enablePassword: boolean | null;
  password: string | null;
  enableScreenshotProtection: boolean | null;
  enableScreenFencing: boolean | null;
  enableSearch: boolean | null;
  expiresAt: Date | null;
  enableAllowList: boolean | null;
  allowList: string[];
  enableDenyList: boolean | null;
  denyList: string[];
  enableCustomMetaTag: boolean | null;
  enableEmbed: boolean;
  metaTitle: string | null;
  metaDescription: string | null;
  metaImage: string | null;
  metaFavicon: string | null;
  enableAgreement: boolean | null;
  agreementId: string | null;
  enableWatermark: boolean | null;
  watermarkConfigId: string | null;
  watermarkConfig: {
    text?: string | undefined;
    isTiled?: boolean | undefined;
    color?: string | undefined;
    fontSize?: number | undefined;
    opacity?: number | undefined;
    rotation?: number | undefined;
    position?: string | undefined;
  } | null;
  tagIds: string[];
  enableCustomFields: boolean | null;
  customFields: Array<{
    type: string;
    identifier: string;
    label: string;
    placeholder?: string | undefined;
    required?: boolean | undefined;
    options?: string[] | undefined;
  }> | null;
  pauseWhenMuted: boolean | null;
  disablePlaybackSpeedChange: boolean | null;
  disableFastForward: boolean | null;
  brandKitId: string | null;
  enableIndexFile: boolean | null;
  domainId: string | null;
  key: string | null;
  fileRequestNodeId: string | null;
  fileRequestDataRoomNodeId: string | null;
  viewerUploadEnabled: boolean;
  viewerFolderUploadEnabled: boolean;
  viewerManagePermissions: string[];
  boardSectionIds: string[];
  dataroomNewContentPermissionPolicy: DataroomNewContentPolicy | null;
}

const getLinkSchema = z.object({
  linkId: linkIdSchema,
  organizationId: organizationIdSchema,
});

type GetLinkParams = z.infer<typeof getLinkSchema>;

export const getLink = withActionAuthAndOrg<
  GetLinkParams & Record<string, unknown>,
  LinkDetails | null
>(
  async (
    context: OrgActionContext,
    params: GetLinkParams & Record<string, unknown>,
  ): Promise<ActionOutcome<LinkDetails | null>> => {
    const { linkId } = params;
    const translate = await serverMsgTranslator();
    const messages = linkActionMessages;

    try {
      const link = await db.query.Link.findFirst({
        columns: {
          id: true,
          name: true,
          description: true,
          documentId: true,
          dataRoomId: true,
          linkType: true,
          groupId: true,
          audienceType: true,
          domainId: true,
          key: true,
          emailProtected: true,
          emailAuthenticated: true,
          allowDownload: true,
          enableNotification: true,
          password: true,
          enableScreenshotProtection: true,
          enableScreenFencing: true,
          enableSearch: true,
          expiresAt: true,
          enableAllowList: true,
          allowList: true,
          enableDenyList: true,
          denyList: true,
          enableCustomMetaTag: true,
          enableEmbed: true,
          metaTitle: true,
          metaDescription: true,
          metaImage: true,
          metaFavicon: true,
          enableAgreement: true,
          agreementDocumentId: true,
          enableWatermark: true,
          watermarkConfigId: true,
          watermarkConfigJson: true,
          pauseWhenMuted: true,
          disablePlaybackSpeedChange: true,
          disableFastForward: true,
          brandKitId: true,
          enableIndexFile: true,
          fileRequestNodeId: true,
          fileRequestDataRoomNodeId: true,
          viewerUploadEnabled: true,
          viewerFolderUploadEnabled: true,
          viewerManagePermissions: true,
          dataroomNewContentPermissionPolicy: true,
        },
        where: { id: linkId, organizationId: context.organization.id },
        with: {
          watermarkConfig: {
            columns: {
              id: true,
              name: true,
              watermarkConfig: true,
            },
          },
          LinkTags: {
            columns: {
              tagId: true,
            },
          },
          CustomFields: {
            columns: {
              type: true,
              identifier: true,
              label: true,
              placeholder: true,
              required: true,
              options: true,
            },
            orderBy: { orderIndex: "asc" },
          },
        },
      });

      if (!link) {
        return {
          success: true,
          data: null,
        };
      }
      if (
        link.dataRoomId &&
        !(await roomVisibleToActor(link.dataRoomId, {
          userId: context.user.id,
          scope: contentScopeForRole(context.role),
        }))
      ) {
        return { success: true, data: null };
      }
      // room-linked docs): this reader returns key + allow/deny lists.
      if (!link.dataRoomId && link.documentId) {
        try {
          await assertDocumentAccess(context.organization.id, link.documentId, {
            userId: context.user.id,
            scope: contentScopeForRole(context.role),
          });
        } catch {
          return { success: true, data: null };
        }
      }
      // destination folder's links (mirrors assertCanManageLink).
      // Collect links: destination room visibility via the target room node.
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
          return { success: true, data: null };
        }
      }

      let watermarkConfig: {
        text?: string | undefined;
        isTiled?: boolean | undefined;
        color?: string | undefined;
        fontSize?: number | undefined;
        opacity?: number | undefined;
        rotation?: number | undefined;
        position?: string | undefined;
      } | null = null;

      if (link.watermarkConfigId && link.watermarkConfig) {
        const rawSavedWatermark: unknown = link.watermarkConfig.watermarkConfig;
        const savedWatermark = (
          typeof rawSavedWatermark === "object" && rawSavedWatermark !== null
            ? rawSavedWatermark
            : {}
        ) as {
          text?: string | undefined;
          isTiled?: boolean | undefined;
          color?: string | undefined;
          fontSize?: number | undefined;
          opacity?: number | undefined;
          rotation?: number | undefined;
          position?: string | undefined;
        };
        watermarkConfig = {
          text: savedWatermark.text || "",
          isTiled: savedWatermark.isTiled ?? false,
          position: savedWatermark.position || "center",
          rotation: savedWatermark.rotation ?? 45,
          color: savedWatermark.color || "#000000",
          fontSize: savedWatermark.fontSize ?? 12,
          opacity: savedWatermark.opacity ?? 0.5,
        };
      } else if (link.watermarkConfigJson) {
        const manualConfig = link.watermarkConfigJson as {
          text?: string | undefined;
          isTiled?: boolean | undefined;
          color?: string | undefined;
          fontSize?: number | undefined;
          opacity?: number | undefined;
          rotation?: number | undefined;
          position?: string | undefined;
        };
        watermarkConfig = {
          ...manualConfig,
        };
      }

      const customFields =
        link.CustomFields.length > 0
          ? link.CustomFields.map((field) => ({
              type: field.type,
              identifier: field.identifier,
              label: field.label,
              placeholder: field.placeholder || undefined,
              required: field.required || undefined,
              options:
                field.options && field.options.length > 0
                  ? field.options
                  : undefined,
            }))
          : null;

      // Recipient allow/deny lists are edit-grade data: actors without
      // links:edit get empty lists (mirrors the v1 detail handler).

      return {
        success: true,
        data: {
          id: link.id,
          name: link.name,
          description: link.description,
          documentId: link.documentId,
          dataRoomId: link.dataRoomId,
          linkType: link.linkType,
          groupId: link.groupId,
          audienceType: link.audienceType,
          emailProtected: link.emailProtected,
          emailAuthenticated: link.emailAuthenticated,
          allowDownload: link.allowDownload,
          enableNotification: link.enableNotification,
          enablePassword: !!link.password,
          password: "",
          enableScreenshotProtection: link.enableScreenshotProtection,
          enableScreenFencing: link.enableScreenFencing,
          enableSearch: link.enableSearch,
          expiresAt: link.expiresAt,
          enableAllowList: link.enableAllowList ?? false,
          allowList: link.allowList ?? [],
          enableDenyList: link.enableDenyList ?? false,
          denyList: link.denyList ?? [],
          enableCustomMetaTag: link.enableCustomMetaTag,
          enableEmbed: link.enableEmbed,
          metaTitle: link.metaTitle,
          metaDescription: link.metaDescription,
          metaImage: link.metaImage,
          metaFavicon: link.metaFavicon,
          enableAgreement: link.enableAgreement,
          agreementId: link.agreementDocumentId,
          enableWatermark: link.enableWatermark,
          watermarkConfigId: link.watermarkConfigId,
          watermarkConfig,
          tagIds: link.LinkTags.map((lt) => lt.tagId),
          enableCustomFields: link.CustomFields.length > 0,
          customFields,
          pauseWhenMuted: link.pauseWhenMuted,
          disablePlaybackSpeedChange: link.disablePlaybackSpeedChange,
          disableFastForward: link.disableFastForward,
          brandKitId: link.brandKitId ?? null,
          enableIndexFile: link.enableIndexFile,
          domainId: link.domainId,
          key: link.key,
          fileRequestNodeId: link.fileRequestNodeId,
          fileRequestDataRoomNodeId: link.fileRequestDataRoomNodeId,
          viewerUploadEnabled: link.viewerUploadEnabled,
          viewerFolderUploadEnabled: link.viewerFolderUploadEnabled,
          viewerManagePermissions: normalizeManagePerms(
            link.viewerManagePermissions,
          ),
          boardSectionIds:
            link.linkType === "DATAROOM_LINK"
              ? await (
                  await import("@/features/datarooms/server/requests/linkSections")
                ).linkSectionIds(link.id)
              : [],
          dataroomNewContentPermissionPolicy:
            link.dataroomNewContentPermissionPolicy,
        },
      };
    } catch (error) {
      console.error("Error fetching link:", error);
      return {
        success: false,
        error: publicErrorMessage(
          error,
          translate(messages.failedFetchLink),
          "link:get",
        ),
      };
    }
  },
  { schema: getLinkSchema },
);
