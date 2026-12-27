import "server-only";

import { type NextRequest } from "next/server";
import { z } from "zod";

import {
  ACCESS_LIST_MAX_LENGTH,
  MAX_TAGS_PER_ENTITY,
  WATERMARK_TEXT_MAX_LENGTH,
} from "@hvelv/shared/api/schemas/v1-writes";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toLink } from "@/features/links/server/api-v1/schema";
import { createLink } from "@/features/links/server/links.service";
import {
  customFieldSchema,
  serveableImage,
} from "@/features/links/server/utils/linkSchemas";
import { createV1 } from "@/lib/api/v1Resource";

export const createLinkBodySchema = z
  .object({
    name: z.string().trim().max(255).optional().describe("Display name."),
    description: z
      .string()
      .max(500)
      .nullable()
      .optional()
      .describe("Link description."),
    documentId: z
      .uuid()
      .optional()
      .describe("Document to share. Mutually exclusive with dataroomId."),
    dataroomId: z
      .uuid()
      .optional()
      .describe("Dataroom to share. Mutually exclusive with documentId."),
    groupId: z.uuid().optional().describe("Viewer group for GROUP audience."),
    tagIds: z
      .array(z.uuid())
      .max(MAX_TAGS_PER_ENTITY)
      .optional()
      .describe("Tag ids to attach."),
    key: z
      .string()
      .trim()
      .max(100)
      .optional()
      .describe("Custom viewer URL slug."),
    domainId: z.uuid().optional().describe("Custom domain id."),
    linkType: z
      .enum([
        "DOCUMENT_LINK",
        "DATAROOM_LINK",
        "DOCUMENT_PERSONAL_LINK",
        "FILE_REQUEST_LINK",
      ])
      .optional()
      .describe("Link type. Derived from dataroomId when omitted."),
    audienceType: z
      .enum(["GENERAL", "GROUP", "TEAM"])
      .optional()
      .describe("Audience type."),
    // Protection settings (require links:protection on the key's role).
    emailProtected: z
      .boolean()
      .optional()
      .describe("Require email before viewing."),
    emailAuthenticated: z
      .boolean()
      .optional()
      .describe("Require OTP email verification."),
    enablePassword: z
      .boolean()
      .optional()
      .describe("Enable password protection."),
    password: z
      .string()
      .min(1)
      .max(200)
      .optional()
      .describe("Link password (write-only)."),
    allowDownload: z
      .boolean()
      .optional()
      .describe("Allow viewers to download."),
    expiresAt: z.iso
      .datetime()
      .nullable()
      .optional()
      .describe("ISO expiration, or null."),
    enableAllowList: z.boolean().optional(),
    allowList: z
      .string()
      .max(ACCESS_LIST_MAX_LENGTH)
      .optional()
      .describe("Comma/newline separated allowed emails or domains."),
    enableDenyList: z.boolean().optional(),
    denyList: z
      .string()
      .max(ACCESS_LIST_MAX_LENGTH)
      .optional()
      .describe("Comma/newline separated denied emails or domains."),
    enableScreenshotProtection: z.boolean().optional(),
    enableScreenFencing: z.boolean().optional(),
    enableSearch: z.boolean().optional(),
    enableNotification: z.boolean().optional(),
    pauseWhenMuted: z.boolean().optional(),
    disablePlaybackSpeedChange: z.boolean().optional(),
    disableFastForward: z.boolean().optional(),
    enableIndexFile: z.boolean().optional(),
    enableAgreement: z
      .boolean()
      .optional()
      .describe("Require agreement acceptance."),
    agreementId: z.uuid().optional().describe("Agreement document id."),
    enableWatermark: z.boolean().optional(),
    watermarkConfigId: z.uuid().optional(),
    watermarkText: z.string().max(WATERMARK_TEXT_MAX_LENGTH).optional(),
    watermarkApplyOn: z.enum(["both", "view", "download"]).optional(),
    enableCustomMetaTag: z.boolean().optional(),
    enableEmbed: z
      .boolean()
      .optional()
      .describe("Allow rendering in the dedicated /embed viewer."),
    metaTitle: z.string().max(500).optional(),
    metaDescription: z.string().max(2000).optional(),
    metaImage: serveableImage("metaImage").optional(),
    metaFavicon: serveableImage("metaFavicon").optional(),
    brandKitId: z.uuid().nullable().optional(),
    enableCustomFields: z.boolean().optional(),
    customFields: z.array(customFieldSchema).max(3).optional(),
    // File-request / collection settings.
    viewerUploadEnabled: z.boolean().optional(),
    viewerFolderUploadEnabled: z.boolean().optional(),
    viewerUploadRoomFolderId: z.string().min(1).max(100).nullable().optional(),
    viewerManagePermissions: z
      .array(z.enum(["replace", "version", "delete"]))
      .max(3)
      .optional(),
    fileRequestNodeId: z.string().min(1).max(100).optional(),
    fileRequestDataRoomId: z.string().min(1).max(100).optional(),
    fileRequestDataRoomNodeId: z.string().min(1).max(100).optional(),
    boardSectionIds: z.array(z.uuid()).max(100).optional(),
    dataroomNewContentPermissionPolicy: z
      .enum(["EXCLUDE", "AUTO_INCLUDE", "APPROVE_EACH"])
      .nullable()
      .optional(),
  })
  .strict()
  .refine((v) => Boolean(v.documentId || v.dataroomId), {
    error: "documentId or dataroomId is required",
  })
  .refine((v) => !(v.documentId && v.dataroomId), {
    error: "Provide documentId or dataroomId, not both",
  });

export async function createLinkV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  return createV1({
    request,
    schema: createLinkBodySchema,
    create: async (body) => {
      const { dataroomId, ...rest } = body;
      return (
        await createLink(actorFromApiKey(context), {
          ...rest,
          dataRoomId: dataroomId,
          expiresAt: body.expiresAt ?? undefined,
        })
      ).link;
    },
    toEntry: toLink,
    location: (link) => `/api/v1/links/${link.id}`,
  });
}
