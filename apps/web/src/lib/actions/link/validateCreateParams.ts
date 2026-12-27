import "server-only";

import { db } from "@hvelv/db";

import { prepLinkPwd } from "@/features/auth/server/utils/password";
import { linkSchema } from "@/features/links/server/utils/linkSchemas";
import type { LinkWriteFields } from "@/features/links/shared/linkWriteFields";
import { fromZodError } from "@/lib/api/errors";
import { linkActionMessages } from "@/lib/i18n/linkActionMessages";
import type { MsgTr } from "@/lib/i18n/serverMsgTr.server";

export async function prepareLinkParams(
  // LinkWriteFields superset: only schema fields are forwarded below;
  // tags/brandKit/media/search are validated downstream (action + core).
  input: LinkWriteFields & {
    linkId?: string | undefined;
    organizationId: string;
    name?: string | undefined;
    description?: string | undefined;
    documentId?: string | undefined;
    dataRoomId?: string | undefined;
    isFileRequestLink?: boolean | undefined;
    organizationIdParam?: string | undefined;
    translate: MsgTr;
  },
): Promise<
  | { ok: true; hashedPassword?: string | undefined }
  | { ok: false; error: string }
> {
  const { linkId, organizationId, enablePassword, password, translate } = input;
  const messages = linkActionMessages;

  let existingStoredPassword: string | null = null;
  if (linkId) {
    const existingPasswordRow = await db.query.Link.findFirst({
      columns: { password: true },
      where: { id: linkId, organizationId },
    });
    if (!existingPasswordRow) {
      return { ok: false, error: translate(messages.linkNotFound) };
    }
    existingStoredPassword = existingPasswordRow.password;
  }

  const hashedPassword = await prepLinkPwd(
    enablePassword,
    password,
    existingStoredPassword,
  );
  if (enablePassword && !hashedPassword) {
    return {
      ok: false,
      error: translate(messages.passwordRequiredWhenEnabled),
    };
  }

  const validationResult = linkSchema.safeParse({
    name: input.name,
    description: input.description,
    documentId: input.documentId,
    dataRoomId: input.dataRoomId,
    isFileRequestLink: Boolean(input.isFileRequestLink),
    emailProtected: input.emailProtected,
    emailAuthenticated: input.emailAuthenticated,
    allowDownload: input.allowDownload,
    enableNotification: input.enableNotification,
    enablePassword: input.enablePassword,
    password: hashedPassword,
    enableScreenshotProtection: input.enableScreenshotProtection,
    enableScreenFencing: input.enableScreenFencing,
    expiresAt: input.expiresAt,
    enableAllowList: input.enableAllowList,
    allowList: input.allowList,
    enableDenyList: input.enableDenyList,
    denyList: input.denyList,
    enableCustomMetaTag: input.enableCustomMetaTag,
    metaTitle: input.metaTitle,
    metaDescription: input.metaDescription,
    metaImage: input.metaImage,
    metaFavicon: input.metaFavicon,
    enableAgreement: input.enableAgreement,
    agreementId: input.agreementId,
    enableWatermark: input.enableWatermark,
    watermarkConfigId: input.watermarkConfigId,
    watermarkText: input.watermarkText,
    watermarkImage: input.watermarkImage,
    watermarkIsTiled: input.watermarkIsTiled,
    watermarkPosition: input.watermarkPosition,
    watermarkRotation: input.watermarkRotation,
    watermarkColor: input.watermarkColor,
    watermarkFontSize: input.watermarkFontSize,
    watermarkOpacity: input.watermarkOpacity,
    watermarkFontFamily: input.watermarkFontFamily,
    watermarkApplyOn: input.watermarkApplyOn,
    enableCustomFields: input.enableCustomFields,
    customFields: input.customFields,
    organizationId: input.organizationIdParam,
  });

  if (!validationResult.success) {
    const zodErrorResponse = fromZodError(validationResult.error);
    return { ok: false, error: zodErrorResponse.error.message };
  }

  return { ok: true, hashedPassword };
}
