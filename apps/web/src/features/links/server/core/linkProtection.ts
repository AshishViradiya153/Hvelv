import type { LinkAudienceType } from "@hvelv/db/enums";

import { isAdmin } from "@/features/auth";
import type { ApiActor } from "@/features/auth/server";
import { ApiError } from "@/lib/api/errors";

import { PROTECTION_FIELDS } from "./protectionFields";

/** True when a stored link row carries any protection-field value a
 * clone would copy verbatim (duplicate requires links:protection then). */
export function linkCarriesProtection(link: {
  password?: string | null | undefined;
  expiresAt?: Date | string | null | undefined;
  allowList?: readonly string[] | null | undefined;
  denyList?: readonly string[] | null | undefined;
  enableAllowList?: boolean | null | undefined;
  enableDenyList?: boolean | null | undefined;
  allowDownload?: boolean | null | undefined;
  emailProtected?: boolean | null | undefined;
  emailAuthenticated?: boolean | null | undefined;
  enableAgreement?: boolean | null | undefined;
  agreementDocumentId?: string | null | undefined;
  domainId?: string | null | undefined;
  groupId?: string | null | undefined;
  audienceType?: LinkAudienceType | null | undefined;
  enableScreenshotProtection?: boolean | null | undefined;
  enableScreenFencing?: boolean | null | undefined;
  enableWatermark?: boolean | null | undefined;
  watermarkConfigId?: string | null | undefined;
  brandKitId?: string | null | undefined;
  viewerUploadEnabled?: boolean | null | undefined;
  viewerFolderUploadEnabled?: boolean | null | undefined;
  viewerManagePermissions?: readonly string[] | null | undefined;
  enableIndexFile?: boolean | null | undefined;
  pauseWhenMuted?: boolean | null | undefined;
  disablePlaybackSpeedChange?: boolean | null | undefined;
  disableFastForward?: boolean | null | undefined;
  viewerUploadRoomFolderId?: string | null | undefined;
  dataroomNewContentPermissionPolicy?: string | null | undefined;
  key?: string | null | undefined;
}): boolean {
  return Boolean(
    link.password ||
    link.expiresAt ||
    link.allowList?.length ||
    link.denyList?.length ||
    link.enableAllowList ||
    link.enableDenyList ||
    link.allowDownload === true ||
    link.emailProtected === false ||
    link.emailAuthenticated === false ||
    link.brandKitId ||
    link.viewerUploadEnabled ||
    link.viewerFolderUploadEnabled ||
    link.viewerManagePermissions?.length ||
    link.enableIndexFile ||
    link.pauseWhenMuted ||
    link.disablePlaybackSpeedChange ||
    link.disableFastForward ||
    link.viewerUploadRoomFolderId ||
    link.dataroomNewContentPermissionPolicy != null ||
    link.enableAgreement ||
    link.agreementDocumentId ||
    link.domainId ||
    link.groupId ||
    (link.audienceType && link.audienceType !== "GENERAL") ||
    link.enableScreenshotProtection ||
    link.enableScreenFencing ||
    link.enableWatermark ||
    link.watermarkConfigId ||
    link.key,
  );
}

export function assertLinkProtectionPermission(
  actor: { role: ApiActor["role"] },
  input: object,
  mode: "create" | "update",
): void {
  const fields = input as Record<string, unknown>;
  let touched: string[];
  if (mode === "create") {
    touched = [];
    if (
      typeof fields["password"] === "string" &&
      fields["password"]["length"] > 0
    )
      touched.push("password");
    if (fields["enablePassword"] === true) touched.push("password");
    if (fields["expiresAt"] != null) touched.push("expiresAt");
    const listTouched = (v: unknown) =>
      (Array.isArray(v) && v.length > 0) ||
      (typeof v === "string" && v.trim().length > 0);
    if (listTouched(fields["allowList"]) || fields["enableAllowList"] === true)
      touched.push("allowList");
    if (listTouched(fields["denyList"]) || fields["enableDenyList"] === true)
      touched.push("denyList");
    if (fields["enableAgreement"] === true) touched.push("enableAgreement");
    // Weakening vs secure create defaults is gated too: without this a
    // create-only actor could mint fully-open links (update is gated).
    if (fields["emailProtected"] === false) touched.push("emailProtected");
    if (fields["emailAuthenticated"] === false)
      touched.push("emailAuthenticated");
    if (fields["allowDownload"] === true) touched.push("allowDownload");
    if (fields["enableScreenshotProtection"] === true)
      touched.push("enableScreenshotProtection");
    if (fields["enableScreenFencing"] === true)
      touched.push("enableScreenFencing");
    if (fields["enableWatermark"] === true) touched.push("enableWatermark");
    if (
      fields["watermarkConfigId"] != null ||
      fields["watermarkConfigJson"] != null
    )
      touched.push("watermarkConfigId");
    if (fields["brandKitId"] != null) touched.push("brandKitId");
    if (fields["domainId"] != null) touched.push("domainId");
    if (fields["groupId"] != null) touched.push("groupId");
    if (
      fields["audienceType"] !== undefined &&
      fields["audienceType"] !== "GENERAL"
    )
      touched.push("audienceType");
    if (typeof fields["key"] === "string" && fields["key"].trim().length > 0)
      touched.push("key");
    if (fields["viewerUploadEnabled"] === true)
      touched.push("viewerUploadEnabled");
    if (fields["viewerFolderUploadEnabled"] === true)
      touched.push("viewerFolderUploadEnabled");
    if (
      Array.isArray(fields["viewerManagePermissions"]) &&
      fields["viewerManagePermissions"].length > 0
    )
      touched.push("viewerManagePermissions");
    if (fields["enableIndexFile"] === true) touched.push("enableIndexFile");
    if (fields["pauseWhenMuted"] === true) touched.push("pauseWhenMuted");
    if (fields["disablePlaybackSpeedChange"] === true)
      touched.push("disablePlaybackSpeedChange");
    if (fields["disableFastForward"] === true)
      touched.push("disableFastForward");
    if (
      Array.isArray(fields["boardSectionIds"]) &&
      fields["boardSectionIds"].length > 0
    )
      touched.push("boardSectionIds");
    if (fields["viewerUploadRoomFolderId"] != null)
      touched.push("viewerUploadRoomFolderId");
    if (fields["dataroomNewContentPermissionPolicy"] !== undefined)
      touched.push("dataroomNewContentPermissionPolicy");
    if (fields["agreementId"] != null) touched.push("agreementId");
  } else {
    touched = PROTECTION_FIELDS.filter((field) => fields[field] !== undefined);
  }
  if (touched.length === 0) return;
  if (!isAdmin(actor.role)) {
    throw new ApiError({
      code: "forbidden",
      message: `You do not have permission to update these fields: ${touched.join(", ")}`,
    });
  }
}
