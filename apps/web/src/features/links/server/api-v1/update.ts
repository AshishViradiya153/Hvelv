import "server-only";

import { type NextRequest } from "next/server";
import { z } from "zod";

import { MAX_TAGS_PER_ENTITY } from "@hvelv/shared/api/schemas/v1-writes";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toLink } from "@/features/links/server/api-v1/schema";
import { updateLink } from "@/features/links/server/links.service";
import {
  customFieldSchema,
  serveableImage,
} from "@/features/links/server/utils/linkSchemas";
import { type RouteParams } from "@/lib/api/routeParams";
import { ifMatchVersion } from "@/lib/api/rowVersion";
import { updateV1 } from "@/lib/api/v1Resource";
import { isHostedImageUrl } from "@/lib/storage/hostedImageUrl";

export const updateLinkBodySchema = z
  .object({
    name: z.string().trim().max(255).optional(),
    description: z.string().max(500).nullable().optional(),
    // Empty string clears the slug (core treats trimmed "" as null).
    key: z.string().trim().max(100).optional(),
    isActive: z.boolean().optional(),
    isArchived: z.boolean().optional(),
    groupId: z.uuid().nullable().optional(),
    tagIds: z.array(z.uuid()).max(MAX_TAGS_PER_ENTITY).optional(),
    audienceType: z.enum(["GENERAL", "GROUP", "TEAM"]).optional(),
    domainId: z.uuid().nullable().optional(),
    dataRoomId: z.uuid().optional(),
    // Protection settings (require links:protection, enforced in service).
    emailProtected: z.boolean().optional(),
    emailAuthenticated: z.boolean().optional(),
    allowDownload: z.boolean().optional(),
    enableNotification: z.boolean().optional(),
    password: z.string().min(1).max(200).nullable().optional(),
    enableScreenshotProtection: z.boolean().optional(),
    enableScreenFencing: z.boolean().optional(),
    enableSearch: z.boolean().optional(),
    expiresAt: z.iso.datetime().nullable().optional(),
    allowList: z.array(z.string().max(1000)).max(100).optional(),
    denyList: z.array(z.string().max(1000)).max(100).optional(),
    enableAllowList: z.boolean().optional(),
    enableDenyList: z.boolean().optional(),
    enableCustomMetaTag: z.boolean().optional(),
    // Legacy alias kept for existing v1 clients; prefer enableCustomMetaTag.
    enableCustomMetatag: z.boolean().optional(),
    enableEmbed: z.boolean().optional(),
    metaTitle: z.string().max(500).optional(),
    metaDescription: z.string().max(2000).optional(),
    metaImage: serveableImage("metaImage").optional(),
    metaFavicon: serveableImage("metaFavicon").optional(),
    enableAgreement: z.boolean().optional(),
    agreementId: z.uuid().nullable().optional(),
    enableWatermark: z.boolean().optional(),
    watermarkConfigId: z.uuid().nullable().optional(),
    watermarkConfigJson: z
      .object({
        text: z.string().max(200),
        isTiled: z.boolean(),
        position: z.string().max(32),
        rotation: z.number().int().min(0).max(360),
        color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
        fontSize: z.number().int().min(8).max(72),
        opacity: z.number().min(0).max(1),
        fontFamily: z
          .enum([
            "helvetica",
            "liberation-sans",
            "liberation-sans-bold",
            "liberation-sans-italic",
            "liberation-sans-bold-italic",
          ])
          .optional(),
        applyOn: z.enum(["both", "view", "download"]).optional(),
        image: z
          .object({
            url: z
              .string()
              .max(2048)
              .refine(
                isHostedImageUrl,
                "Watermark image URL must be a hosted image",
              ),
            width: z.number(),
            height: z.number(),
            scale: z.number(),
          })
          .optional(),
      })
      .optional(),
    pauseWhenMuted: z.boolean().optional(),
    disablePlaybackSpeedChange: z.boolean().optional(),
    disableFastForward: z.boolean().optional(),
    brandKitId: z.uuid().nullable().optional(),
    enableIndexFile: z.boolean().optional(),
    viewerUploadEnabled: z.boolean().optional(),
    viewerFolderUploadEnabled: z.boolean().optional(),
    viewerUploadRoomFolderId: z.string().min(1).max(100).nullable().optional(),
    viewerManagePermissions: z
      .array(z.enum(["replace", "version", "delete"]))
      .max(3)
      .optional(),
    boardSectionIds: z.array(z.uuid()).max(100).nullable().optional(),
    dataroomNewContentPermissionPolicy: z
      .enum(["EXCLUDE", "AUTO_INCLUDE", "APPROVE_EACH"])
      .nullable()
      .optional(),
    customFieldsEnabled: z.boolean().optional(),
    customFields: z.array(customFieldSchema).max(3).optional(),
  })
  .strict()
  .transform(({ enableCustomMetaTag, enableCustomMetatag, ...rest }) => ({
    ...rest,
    ...(enableCustomMetaTag !== undefined
      ? { enableCustomMetaTag }
      : enableCustomMetatag !== undefined
        ? { enableCustomMetaTag: enableCustomMetatag }
        : {}),
  }));

export async function updateLinkV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return updateV1({
    request,
    params,
    schema: updateLinkBodySchema,
    notFoundMessage: "Not found",
    update: async (id, body) =>
      (
        await updateLink(
          actorFromApiKey(context),
          id,
          body,
          undefined,
          ifMatchVersion(request),
        )
      )?.link ?? null,
    toEntry: toLink,
  });
}
