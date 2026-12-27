import "server-only";

import { and, db, eq } from "@hvelv/db";
import { LinkPreset } from "@hvelv/db/schema";
import { parseEnabledAccess } from "@hvelv/shared/lib/accessList";

import { prepLinkPwd } from "@/features/auth/server";
import { clampLinkFeatures } from "@/features/billing";
import { lockedPlanFeatures } from "@/features/billing/server";
import {
  assertAgreementAttachment,
  type AgreementAttachmentAccess,
} from "@/features/links/server/core/agreementAttachment";
import { assertBrandKitInOrg } from "@/features/links/server/core/brandKitOwnership";
import { parseLinkExpiry } from "@/features/links/server/core/linkCrud.ts";
import { checkMetaImages } from "@/features/links/server/core/metaImageValidation";
import { watermarkConfigError } from "@/features/links/server/core/watermarkConfigOwnership";
import { coupleEmailAccess } from "@/features/links/shared/status/emailAccessCoupling";
import {
  agreementDocId,
  buildMetaTagFields,
  processEmailProtection,
  type WatermarkConfig,
} from "@/features/links/shared/utils/linkUtils.ts";
import { linkActionMessages } from "@/lib/i18n/linkActionMessages";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { isHostedImageUrl } from "@/lib/storage/hostedImageUrl";
import { discardUploadedImages, uploadImage } from "@/lib/storage/imageStore";
import { deleteStoredWatermarkImage } from "@/lib/utils/watermark/watermarkImageUpload";

import {
  buildWatermarkValues,
  conflictError,
  presetPlanStrips,
  replacePresetTags,
  resolvePresetTagIds,
  type LinkPresetCrudOutcome,
  type LinkPresetCustomFieldInput,
  type LinkPresetWriteInput,
} from "./linkPresetShared";

export async function updateLinkPresetCore(
  organizationId: string,
  input: LinkPresetWriteInput & { id: string },
  access?: AgreementAttachmentAccess | null,
): Promise<LinkPresetCrudOutcome<{ id: string; name: string }>> {
  const existing = await db.query.LinkPreset.findFirst({
    columns: {
      updatedAt: true,
      name: true,
      emailProtected: true,
      emailAuthenticated: true,
      allowDownload: true,
      enableNotification: true,
      enablePassword: true,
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
      metaTitle: true,
      metaDescription: true,
      metaImage: true,
      metaFavicon: true,
      enableAgreement: true,
      agreementDocumentId: true,
      enableIndexFile: true,
      viewerUploadEnabled: true,
      enableWatermark: true,
      watermarkConfigId: true,
      watermarkConfigJson: true,
      enableCustomFields: true,
      customFields: true,
      pauseWhenMuted: true,
      disablePlaybackSpeedChange: true,
      disableFastForward: true,
      brandKitId: true,
    },
    where: { id: input.id, organizationId },
  });

  if (!existing) {
    return {
      ok: false,
      error: "not_found",
      message: "Link preset not found",
    };
  }

  const planLocked = await lockedPlanFeatures(organizationId);
  const linkSecureAllowed = !planLocked("linkSecure");

  // A stored expiry may already be past: validate only a changed value or
  // editing an expired preset can never succeed.
  const expiresAtChanged =
    input.expiresAt !== undefined &&
    (input.expiresAt === null
      ? existing.expiresAt !== null
      : !existing.expiresAt ||
        new Date(input.expiresAt).getTime() !== existing.expiresAt.getTime());

  // Merge-patch: undefined means "leave unchanged". Callers sending full
  // objects (dashboard form) get identical results to a full replace.
  const emailTouched =
    input.emailProtected !== undefined ||
    input.emailAuthenticated !== undefined ||
    input.enableNotification !== undefined ||
    input.allowList !== undefined ||
    input.enableAllowList !== undefined ||
    input.denyList !== undefined ||
    input.enableDenyList !== undefined;

  let finalEmailProtected = existing.emailProtected ?? true;
  let finalEmailAuthenticated = existing.emailAuthenticated ?? false;
  let finalEnableNotification = existing.enableNotification;
  let finalEnableAllowList = existing.enableAllowList ?? false;
  let finalEnableDenyList = existing.enableDenyList ?? false;
  let allowListInput = input.allowList;
  let denyListInput = input.denyList;
  if (emailTouched) {
    const overlayAllowList =
      input.allowList ?? (existing.allowList ?? []).join(", ");
    const overlayDenyList =
      input.denyList ?? (existing.denyList ?? []).join(", ");
    const coupledEmail = coupleEmailAccess(
      {
        emailProtected: existing.emailProtected ?? true,
        emailAuthenticated: existing.emailAuthenticated ?? false,
        enableNotification: existing.enableNotification,
      },
      {
        emailProtected: input.emailProtected,
        emailAuthenticated: input.emailAuthenticated,
        enableNotification: input.enableNotification,
      },
    );
    ({
      finalEmailProtected,
      finalEmailAuthenticated,
      finalEnableNotification,
      finalEnableAllowList,
      finalEnableDenyList,
    } = processEmailProtection(
      coupledEmail.emailProtected,
      coupledEmail.emailAuthenticated,
      coupledEmail.enableNotification,
      overlayAllowList,
      input.enableAllowList ?? existing.enableAllowList ?? undefined,
      overlayDenyList,
      input.enableDenyList ?? existing.enableDenyList ?? undefined,
    ));
    allowListInput = overlayAllowList;
    denyListInput = overlayDenyList;
  }
  if (!linkSecureAllowed) {
    finalEnableAllowList = false;
    finalEnableDenyList = false;
  }

  const effectiveEnablePassword =
    input.enablePassword ?? existing.enablePassword ?? false;
  const hashedPassword = await prepLinkPwd(
    effectiveEnablePassword,
    input.password,
    existing.password,
  );

  if (effectiveEnablePassword && !hashedPassword) {
    return {
      ok: false,
      error: "bad_request",
      message: "Password is required when password protection is enabled",
    };
  }

  const conflictMessage = emailTouched
    ? conflictError(
        {
          ...input,
          allowList: allowListInput,
          denyList: denyListInput,
          enableAllowList: finalEnableAllowList,
          enableDenyList: finalEnableDenyList,
        },
        await serverMsgTranslator(),
      )
    : null;
  if (conflictMessage) {
    return { ok: false, error: "bad_request", message: conflictMessage };
  }

  const effectiveEnableAgreement =
    !planLocked("oneClickNda") &&
    (input.enableAgreement ?? existing.enableAgreement ?? false);
  const effectiveAgreementId = agreementDocId(
    effectiveEnableAgreement,
    input.agreementId ?? existing.agreementDocumentId ?? undefined,
    false,
  );
  if (effectiveEnableAgreement) {
    if (!effectiveAgreementId) {
      return {
        ok: false,
        error: "bad_request",
        message: "Please select an agreement",
      };
    }
    finalEmailProtected = true;
  }

  const tagResolution = await resolvePresetTagIds(organizationId, input.tagIds);
  if (!tagResolution.ok) {
    return { ok: false, error: "bad_request", message: tagResolution.message };
  }

  const metaTouched =
    input.enableCustomMetaTag !== undefined ||
    input.metaTitle !== undefined ||
    input.metaDescription !== undefined ||
    input.metaImage !== undefined ||
    input.metaFavicon !== undefined;
  const effectiveEnableMetaTag =
    !planLocked("linkNotify") &&
    (input.enableCustomMetaTag ?? existing.enableCustomMetaTag ?? false);
  if (effectiveEnableMetaTag && (input.metaImage || input.metaFavicon)) {
    const metaCheck = checkMetaImages(
      input.metaImage,
      input.metaFavicon,
      organizationId,
    );
    if (!metaCheck.ok) {
      return {
        ok: false,
        error: metaCheck.code === "forbidden" ? "forbidden" : "bad_request",
        message: metaCheck.message,
      };
    }
  }

  let uploadedMetaImage = input.metaImage ?? existing.metaImage ?? undefined;
  let uploadedMetaFavicon =
    input.metaFavicon ?? existing.metaFavicon ?? undefined;
  let imageUploadError: string | null = null;

  const uploaded: string[] = [];
  // Any-save plan strips, mirroring linkUpdate.
  const finalEnableSearch =
    !planLocked("documentSearch") &&
    (input.enableSearch ?? existing.enableSearch ?? false);
  const finalEnableScreenFencing =
    !planLocked("screenFencing") &&
    (input.enableScreenFencing ?? existing.enableScreenFencing ?? false);

  let replacedWatermarkImage: { url?: string | undefined } | null = null;

  const watermarkTouched =
    input.enableWatermark !== undefined ||
    input.watermarkConfigId !== undefined ||
    input.watermarkText !== undefined ||
    input.watermarkImage !== undefined ||
    input.watermarkIsTiled !== undefined ||
    input.watermarkPosition !== undefined ||
    input.watermarkRotation !== undefined ||
    input.watermarkColor !== undefined ||
    input.watermarkFontSize !== undefined ||
    input.watermarkOpacity !== undefined ||
    input.watermarkFontFamily !== undefined ||
    input.watermarkApplyOn !== undefined;
  const effectiveEnableWatermark =
    linkSecureAllowed &&
    (input.enableWatermark ?? existing.enableWatermark ?? false);

  let watermarkConfigId: string | null | undefined;
  let watermarkConfigJson: WatermarkConfig | undefined;
  const existingWmRaw = existing.watermarkConfigJson;
  const existingWm =
    typeof existingWmRaw === "object" && existingWmRaw !== null
      ? (existingWmRaw as WatermarkConfig)
      : null;
  if (watermarkTouched && effectiveEnableWatermark) {
    const hasSource =
      input.watermarkConfigId !== undefined ||
      input.watermarkText !== undefined ||
      input.watermarkImage !== undefined ||
      existing.watermarkConfigId ||
      existingWm?.text ||
      existingWm?.image;
    if (!hasSource) {
      return {
        ok: false,
        error: "bad_request",
        message:
          "Please select a watermark config, enter watermark text, or upload an image",
      };
    }
    // Merge stored inline config under the patch: unspecified fields keep
    // their values instead of resetting to builder defaults (a rotation-only
    // PATCH previously built null and silently disabled the watermark).
    ({ watermarkConfigId, watermarkConfigJson } = buildWatermarkValues({
      ...input,
      enableWatermark: true,
      watermarkConfigId:
        input.watermarkConfigId ?? existing.watermarkConfigId ?? undefined,
      watermarkText: input.watermarkText ?? existingWm?.text,
      watermarkIsTiled: input.watermarkIsTiled ?? existingWm?.isTiled,
      watermarkPosition: input.watermarkPosition ?? existingWm?.position,
      watermarkRotation: input.watermarkRotation ?? existingWm?.rotation,
      watermarkColor: input.watermarkColor ?? existingWm?.color,
      watermarkFontSize: input.watermarkFontSize ?? existingWm?.fontSize,
      watermarkOpacity: input.watermarkOpacity ?? existingWm?.opacity,
      watermarkFontFamily: input.watermarkFontFamily ?? existingWm?.fontFamily,
      watermarkApplyOn: input.watermarkApplyOn ?? existingWm?.applyOn,
      watermarkImage: input.watermarkImage ?? existingWm?.image,
    }));
    const watermarkError = await watermarkConfigError(
      organizationId,
      watermarkConfigId,
    );
    if (watermarkError)
      return { ok: false, error: "not_found", message: watermarkError };

    const previousImage = existingWm?.image;
    if (
      previousImage?.url &&
      watermarkConfigJson?.image?.url !== previousImage.url
    ) {
      replacedWatermarkImage = previousImage;
    }
  }

  const customFieldsTouched =
    input.customFields !== undefined || input.enableCustomFields !== undefined;
  const effectiveEnableCustomFields =
    input.enableCustomFields ?? existing.enableCustomFields ?? false;

  let resolvedBrandKitId: string | null | undefined = undefined;
  if (input.brandKitId !== undefined) {
    const brandKitResolved = await assertBrandKitInOrg(
      organizationId,
      input.brandKitId,
    );
    if (!brandKitResolved.ok) {
      return {
        ok: false,
        error: "bad_request",
        message: brandKitResolved.message,
      };
    }
    resolvedBrandKitId = brandKitResolved.id;
  }

  if (metaTouched && effectiveEnableMetaTag) {
    try {
      if (input.metaImage) {
        uploadedMetaImage = await uploadImage({
          imageSource: input.metaImage,
          organizationId,
          imageType: "metadata",
          imageSubtype: "metaImage",
          identifier: input.id,
        });
        if (uploadedMetaImage !== input.metaImage.trim())
          uploaded.push(uploadedMetaImage);
      }

      if (input.metaFavicon) {
        uploadedMetaFavicon = await uploadImage({
          imageSource: input.metaFavicon,
          organizationId,
          imageType: "metadata",
          imageSubtype: "metaFavicon",
          identifier: input.id,
        });
        if (uploadedMetaFavicon !== input.metaFavicon.trim())
          uploaded.push(uploadedMetaFavicon);
      }
    } catch (error) {
      await discardUploadedImages(uploaded, organizationId);
      console.error(
        "Failed to upload metadata images for preset:",
        input.id,
        error,
      );
      imageUploadError = (await serverMsgTranslator())(
        linkActionMessages.imageUploadKeepPrevious,
      );
      uploadedMetaImage = existing.metaImage ?? undefined;
      uploadedMetaFavicon = existing.metaFavicon ?? undefined;
    }
  }

  // The objects the new row replaces are deleted only AFTER the write
  // succeeds: a failed write must leave the preset's current image alive.
  const replacedImageUrls: string[] = [];
  if (
    metaTouched &&
    effectiveEnableMetaTag &&
    !imageUploadError &&
    (input.metaImage !== undefined || input.metaFavicon !== undefined)
  ) {
    if (
      existing.metaImage &&
      existing.metaImage !== uploadedMetaImage &&
      isHostedImageUrl(existing.metaImage)
    ) {
      replacedImageUrls.push(existing.metaImage);
    }
    if (
      existing.metaFavicon &&
      existing.metaFavicon !== uploadedMetaFavicon &&
      isHostedImageUrl(existing.metaFavicon)
    ) {
      replacedImageUrls.push(existing.metaFavicon);
    }
  }

  // The preset row and its tags move together: a failed tag write must not
  // leave a preset whose tags silently disagree with the form.
  let attachmentError: string | null = null;
  const readAttachmentError = (): string | null => attachmentError;
  const presetTransaction = db.transaction(async (tx) => {
    if (effectiveEnableAgreement && effectiveAgreementId) {
      try {
        await assertAgreementAttachment(
          tx,
          organizationId,
          effectiveAgreementId,
          {
            userId: access?.userId,
            scope: access?.scope ?? "SHARED",
            requirePageReadiness:
              effectiveAgreementId !== existing.agreementDocumentId ||
              !existing.enableAgreement,
          },
        );
      } catch (error) {
        attachmentError =
          error instanceof Error ? error.message : "Invalid agreement";
        return [];
      }
    }
    // Authoritative plan gate at the write boundary (mirrors linkCreate/linkUpdate).
    const values = clampLinkFeatures(
      {
        ...(input.name !== undefined ? { name: input.name } : {}),
        emailProtected: finalEmailProtected,
        emailAuthenticated: finalEmailAuthenticated,
        allowDownload: input.allowDownload ?? existing.allowDownload ?? false,
        enableNotification: finalEnableNotification,
        enablePassword: effectiveEnablePassword,
        password: hashedPassword ?? "",
        enableScreenshotProtection:
          input.enableScreenshotProtection ??
          existing.enableScreenshotProtection ??
          false,
        enableScreenFencing: finalEnableScreenFencing,
        enableSearch: finalEnableSearch,
        ...(expiresAtChanged
          ? { expiresAt: parseLinkExpiry(input.expiresAt) }
          : {}),
        enableAllowList: finalEnableAllowList,
        allowList: emailTouched
          ? parseEnabledAccess(allowListInput, finalEnableAllowList)
          : (existing.allowList ?? []),
        enableDenyList: finalEnableDenyList,
        denyList: emailTouched
          ? parseEnabledAccess(denyListInput, finalEnableDenyList)
          : (existing.denyList ?? []),
        ...(metaTouched
          ? {
              enableCustomMetaTag: effectiveEnableMetaTag,
              ...buildMetaTagFields(
                effectiveEnableMetaTag,
                input.metaTitle ?? existing.metaTitle ?? undefined,
                input.metaDescription ?? existing.metaDescription ?? undefined,
                uploadedMetaImage,
                uploadedMetaFavicon,
                false,
              ),
            }
          : {}),
        enableAgreement: effectiveEnableAgreement,
        agreementDocumentId: effectiveAgreementId,
        enableIndexFile:
          input.enableIndexFile ?? existing.enableIndexFile ?? false,
        viewerUploadEnabled:
          input.viewerUploadEnabled ?? existing.viewerUploadEnabled ?? false,
        ...(watermarkTouched
          ? {
              enableWatermark: effectiveEnableWatermark,
              watermarkConfigId,
              watermarkConfigJson,
            }
          : {}),
        ...(customFieldsTouched
          ? {
              enableCustomFields: effectiveEnableCustomFields,
              customFields:
                input.customFields ??
                (effectiveEnableCustomFields
                  ? ((existing.customFields as
                      LinkPresetCustomFieldInput[] | null) ?? [])
                  : []),
            }
          : {}),
        pauseWhenMuted:
          input.pauseWhenMuted ?? existing.pauseWhenMuted ?? false,
        disablePlaybackSpeedChange:
          input.disablePlaybackSpeedChange ??
          existing.disablePlaybackSpeedChange ??
          false,
        disableFastForward:
          input.disableFastForward ?? existing.disableFastForward ?? false,
        ...(resolvedBrandKitId !== undefined
          ? { brandKitId: resolvedBrandKitId }
          : {}),
      },
      planLocked,
    );
    const [row] = await tx
      .update(LinkPreset)
      .set({
        ...values,
        ...presetPlanStrips(planLocked),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(LinkPreset.id, input.id),
          eq(LinkPreset.organizationId, organizationId),
          // Compare-and-swap on updatedAt: a concurrent edit must conflict,
          // not silently overwrite merge-patch values derived from a stale read.
          eq(LinkPreset.updatedAt, existing.updatedAt),
        ),
      )
      .returning({ id: LinkPreset.id, name: LinkPreset.name });
    if (!row) {
      const stillExists = await tx.query.LinkPreset.findFirst({
        columns: { id: true },
        where: { id: input.id, organizationId },
      });
      if (stillExists) throw new Error("PRESET_CONFLICT");
      return [];
    }
    if (input.tagIds !== undefined) {
      await replacePresetTags(tx, organizationId, row.id, tagResolution.tagIds);
    }
    return [row];
  });

  let linkPreset: { id: string; name: string } | undefined;
  try {
    [linkPreset] = await presetTransaction;
  } catch (error) {
    await discardUploadedImages(uploaded, organizationId);
    if (error instanceof Error && error.message === "PRESET_CONFLICT") {
      return {
        ok: false,
        error: "conflict",
        message:
          "This preset was changed by someone else. Reload and try again.",
      };
    }
    throw error;
  }

  const attachmentErrorNow = readAttachmentError();
  if (attachmentErrorNow) {
    await discardUploadedImages(uploaded, organizationId);
    return {
      ok: false,
      error: "bad_request",
      message: attachmentErrorNow,
    };
  }

  if (!linkPreset) {
    await discardUploadedImages(uploaded, organizationId);
    return {
      ok: false,
      error: "not_found",
      message: "Link preset not found",
    };
  }

  // The row points at the new objects now, so the replaced ones are garbage.
  await discardUploadedImages(replacedImageUrls, organizationId);
  if (replacedWatermarkImage) {
    await deleteStoredWatermarkImage(replacedWatermarkImage, organizationId);
  }

  return {
    ok: true,
    data: { id: linkPreset.id, name: linkPreset.name },
    ...(imageUploadError ? { warning: imageUploadError } : {}),
  };
}
