import "server-only";

import { db, eq } from "@hvelv/db";
import { LinkPreset } from "@hvelv/db/schema";
import { parseEnabledAccess } from "@hvelv/shared/lib/accessList";

import { prepLinkPwd } from "@/features/auth/server";
import { clampLinkFeatures } from "@/features/billing";
import { claimCapTx, lockedPlanFeatures } from "@/features/billing/server";
import {
  assertAgreementAttachment,
  type AgreementAttachmentAccess,
} from "@/features/links/server/core/agreementAttachment";
import { assertBrandKitInOrg } from "@/features/links/server/core/brandKitOwnership";
import { parseLinkExpiry } from "@/features/links/server/core/linkCrud.ts";
import { checkMetaImages } from "@/features/links/server/core/metaImageValidation";
import { watermarkConfigError } from "@/features/links/server/core/watermarkConfigOwnership";
import {
  agreementDocId,
  buildMetaTagFields,
} from "@/features/links/shared/utils/linkUtils.ts";
import { linkActionMessages } from "@/lib/i18n/linkActionMessages";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { discardUploadedImages, uploadImage } from "@/lib/storage/imageStore";

import {
  buildWatermarkValues,
  conflictError,
  presetPlanStrips,
  replacePresetTags,
  resolveEmailProtection,
  resolvePresetTagIds,
  type LinkPresetCrudOutcome,
  type LinkPresetWriteInput,
} from "./linkPresetShared";

export async function createLinkPresetCore(
  organizationId: string,
  input: LinkPresetWriteInput & { name: string },
  access?: AgreementAttachmentAccess | null,
): Promise<LinkPresetCrudOutcome<{ id: string; name: string }>> {
  const {
    name,
    enablePassword,
    password,
    enableSearch,
    enableCustomMetaTag = false,
    metaTitle,
    metaDescription,
    metaImage,
    metaFavicon,
    enableAgreement = false,
    agreementId,
    enableWatermark = false,
    enableCustomFields = false,
    customFields,
    expiresAt,
    allowDownload = false,
    enableScreenshotProtection = false,
    enableScreenFencing = false,
    enableIndexFile = false,
    viewerUploadEnabled = false,
    pauseWhenMuted = false,
    disablePlaybackSpeedChange = false,
    disableFastForward = false,
    brandKitId,
  } = input;

  const planLocked = await lockedPlanFeatures(organizationId);
  const effectiveEnableAgreement =
    enableAgreement && !planLocked("oneClickNda");
  const effectiveEnableMetaTag =
    enableCustomMetaTag && !planLocked("linkNotify");
  if (effectiveEnableMetaTag) {
    const metaCheck = checkMetaImages(metaImage, metaFavicon, organizationId);
    if (!metaCheck.ok) {
      return {
        ok: false,
        error: metaCheck.code === "forbidden" ? "forbidden" : "bad_request",
        message: metaCheck.message,
      };
    }
  }
  const finalAgreementDocumentId = agreementDocId(
    effectiveEnableAgreement,
    agreementId,
    true,
  );
  if (effectiveEnableAgreement && !finalAgreementDocumentId) {
    return {
      ok: false,
      error: "bad_request",
      message: "Please select an agreement",
    };
  }

  const {
    finalEmailProtected: processedEmailProtected,
    finalEmailAuthenticated: processedEmailAuthenticated,
    finalEnableNotification,
    finalEnableAllowList: derivedEnableAllowList,
    finalEnableDenyList: derivedEnableDenyList,
  } = resolveEmailProtection(input);
  const linkSecureAllowed = !planLocked("linkSecure");
  const finalEnableAllowList = linkSecureAllowed
    ? derivedEnableAllowList
    : false;
  const finalEnableDenyList = linkSecureAllowed ? derivedEnableDenyList : false;

  const finalEmailProtected = effectiveEnableAgreement
    ? true
    : processedEmailProtected;

  const effectiveEnablePassword = enablePassword ?? Boolean(password?.trim());
  const hashedPassword = await prepLinkPwd(effectiveEnablePassword, password);

  if (effectiveEnablePassword && !hashedPassword) {
    return {
      ok: false,
      error: "bad_request",
      message: "Password is required when password protection is enabled",
    };
  }

  const conflictMessage = conflictError(
    {
      ...input,
      enableAllowList: finalEnableAllowList,
      enableDenyList: finalEnableDenyList,
    },
    await serverMsgTranslator(),
  );
  if (conflictMessage) {
    return { ok: false, error: "bad_request", message: conflictMessage };
  }

  const tagResolution = await resolvePresetTagIds(organizationId, input.tagIds);
  if (!tagResolution.ok) {
    return { ok: false, error: "bad_request", message: tagResolution.message };
  }

  const finalEnableSearch =
    !planLocked("documentSearch") && Boolean(enableSearch);
  const finalEnableScreenFencing =
    !planLocked("screenFencing") && Boolean(enableScreenFencing);
  const effectiveEnableWatermark = enableWatermark && !planLocked("linkSecure");

  const { watermarkConfigId, watermarkConfigJson } = buildWatermarkValues({
    ...input,
    enableWatermark: effectiveEnableWatermark,
  });

  const watermarkError = await watermarkConfigError(
    organizationId,
    watermarkConfigId,
  );
  if (watermarkError)
    return { ok: false, error: "not_found", message: watermarkError };

  const brandKitResolved = await assertBrandKitInOrg(
    organizationId,
    brandKitId,
  );
  if (!brandKitResolved.ok) {
    return {
      ok: false,
      error: "bad_request",
      message: brandKitResolved.message,
    };
  }

  let attachmentError: string | null = null;
  const readAttachmentError = (): string | null => attachmentError;
  const [linkPreset] = await db.transaction(async (tx) => {
    if (effectiveEnableAgreement && finalAgreementDocumentId) {
      try {
        await assertAgreementAttachment(
          tx,
          organizationId,
          finalAgreementDocumentId,
          access,
        );
      } catch (error) {
        attachmentError =
          error instanceof Error ? error.message : "Invalid agreement";
        return [];
      }
    }
    await claimCapTx(tx, organizationId, "linkPresets");
    // Authoritative plan gate at the write boundary (mirrors linkCreate/linkUpdate).
    const values = clampLinkFeatures(
      {
        name,
        organizationId,
        emailProtected: finalEmailProtected,
        emailAuthenticated: processedEmailAuthenticated,
        allowDownload,
        enableNotification: finalEnableNotification,
        enablePassword: effectiveEnablePassword,
        password: hashedPassword ?? "",
        enableScreenshotProtection,
        enableScreenFencing: finalEnableScreenFencing,
        enableSearch: finalEnableSearch,
        ...(expiresAt ? { expiresAt: parseLinkExpiry(expiresAt) } : {}),
        enableAllowList: finalEnableAllowList,
        allowList: parseEnabledAccess(input.allowList, finalEnableAllowList),
        enableDenyList: finalEnableDenyList,
        denyList: parseEnabledAccess(input.denyList, finalEnableDenyList),
        enableCustomMetaTag: effectiveEnableMetaTag,
        ...buildMetaTagFields(
          effectiveEnableMetaTag,
          metaTitle,
          metaDescription,
          undefined,
          undefined,
          false,
        ),
        enableAgreement: effectiveEnableAgreement,
        agreementDocumentId: finalAgreementDocumentId,
        enableIndexFile,
        viewerUploadEnabled,
        enableWatermark: effectiveEnableWatermark,
        watermarkConfigId,
        watermarkConfigJson,
        enableCustomFields,
        ...(enableCustomFields && customFields && customFields.length > 0
          ? { customFields }
          : {}),
        pauseWhenMuted,
        disablePlaybackSpeedChange,
        disableFastForward,
        brandKitId: brandKitResolved.id,
      },
      planLocked,
    );
    const rows = await tx
      .insert(LinkPreset)
      .values({ ...values, ...presetPlanStrips(planLocked) })
      .returning({ id: LinkPreset.id, name: LinkPreset.name });
    // Tags live in the same transaction as the preset: a failed tag write
    // must not leave a preset that silently has no tags.
    const created = rows[0];
    if (created) {
      await replacePresetTags(
        tx,
        organizationId,
        created.id,
        tagResolution.tagIds,
      );
    }
    return rows;
  });

  const attachmentErrorNow = readAttachmentError();
  if (attachmentErrorNow) {
    return {
      ok: false,
      error: "bad_request",
      message: attachmentErrorNow,
    };
  }

  if (!linkPreset) {
    return {
      ok: false,
      error: "failed",
      message: "Failed to create link preset",
    };
  }

  let uploadedMetaImage = metaImage;
  let uploadedMetaFavicon = metaFavicon;
  let imageUploadError: string | null = null;

  if (effectiveEnableMetaTag && organizationId) {
    const uploaded: string[] = [];
    try {
      if (metaImage) {
        uploadedMetaImage = await uploadImage({
          imageSource: metaImage,
          organizationId,
          imageType: "metadata",
          imageSubtype: "metaImage",
          identifier: linkPreset.id,
        });
        if (uploadedMetaImage !== metaImage.trim())
          uploaded.push(uploadedMetaImage);
      }

      if (metaFavicon) {
        uploadedMetaFavicon = await uploadImage({
          imageSource: metaFavicon,
          organizationId,
          imageType: "metadata",
          imageSubtype: "metaFavicon",
          identifier: linkPreset.id,
        });
        if (uploadedMetaFavicon !== metaFavicon.trim())
          uploaded.push(uploadedMetaFavicon);
      }

      if (metaImage || metaFavicon) {
        await db
          .update(LinkPreset)
          .set({
            ...buildMetaTagFields(
              effectiveEnableMetaTag,
              metaTitle,
              metaDescription,
              uploadedMetaImage,
              uploadedMetaFavicon,
              false,
            ),
            updatedAt: new Date(),
          })
          .where(eq(LinkPreset.id, linkPreset.id));
      }
    } catch (error) {
      await discardUploadedImages(uploaded, organizationId);
      console.error(
        "Failed to upload metadata images for preset:",
        linkPreset.id,
        error,
      );
      imageUploadError = (await serverMsgTranslator())(
        linkActionMessages.imageUploadFailedPreset,
      );
    }
  }

  return {
    ok: true,
    data: { id: linkPreset.id, name: linkPreset.name },
    ...(imageUploadError ? { warning: imageUploadError } : {}),
  };
}
