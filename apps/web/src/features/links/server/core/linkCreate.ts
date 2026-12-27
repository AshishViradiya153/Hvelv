import { assertTagsInOrgTx } from "@/features/tags/server";
import { defined } from "@/lib/defined";

import "server-only";

import { nanoid } from "nanoid";

import { and, eq, type DbOrTx, type Link as LinkRow } from "@hvelv/db";
import { CustomField, document, Link, LinkTag } from "@hvelv/db/schema";
import { MAX_TAGS_PER_ENTITY } from "@hvelv/shared/api/schemas/v1-writes";
import { parseEnabledAccess } from "@hvelv/shared/lib/accessList";

import { prepLinkPwd } from "@/features/auth/server";
import { clampLinkFeatures } from "@/features/billing";
import { featureAllowed, lockedPlanFeatures } from "@/features/billing/server";
import {
  advisoryXactLock,
  isPersonalOnlyDocument,
} from "@/features/content/server";
import {
  ARCHIVED_DATAROOM_ERROR,
  type DataroomNewContentPolicy,
} from "@/features/datarooms/server";
import { bumpDocumentLinkCount } from "@/features/documents/server";
import { assertAgreementAttachment } from "@/features/links/server/core/agreementAttachment";
import { resolveBrandKitIdInTx } from "@/features/links/server/core/brandKitOwnership";
import { buildLinkDispatch } from "@/features/links/server/core/linkDispatch";
import { checkMetaImages } from "@/features/links/server/core/metaImageValidation";
import { assertWatermarkConfigWrite } from "@/features/links/server/core/watermarkConfigOwnership";
import { revalidateLinks } from "@/features/links/server/status/cacheTags";
import { linkSchema } from "@/features/links/server/utils/linkSchemas";
import type { MergedLinkOptions } from "@/features/links/shared/bulk/bulkCreateLinkMapper.ts";
import { getLinkCreateContext } from "@/features/links/shared/core/linkCreateContext.ts";
import { normalizeLinkDescription } from "@/features/links/shared/status/linkDescription.ts";
import {
  isReservedKeyGlobal,
  isReservedLinkSlug,
  processSlug,
} from "@/features/links/shared/utils/linkSlugValidation.ts";
import {
  agreementDocId,
  buildCustomFields,
  buildMetaTagFields,
  buildWatermarkConfig,
  processEmailProtection,
  watermarkConfigField,
  watermarkConfigForDb,
} from "@/features/links/shared/utils/linkUtils.ts";
import {
  hasDualUpdateModes,
  isUploadCapable,
  normalizeFolderId,
  normalizeUploadManagePerms,
  requiresVerifiedEmail,
  resolveManageEmail,
} from "@/features/sharing";
import { resolveLinkNewContentPolicy } from "@/features/sharing/server";
import { ApiError } from "@/lib/api/errors";
import { isPageConvertibleType } from "@/lib/constants/fileTypes";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";

import {
  activeRoomFolderInTx,
  assertDestination,
  assertGroupRoomCompatible,
  linkKeyConflictWhere,
  linkKeyLockKey,
  parseLinkExpiry,
  roomHiddenFromActor,
  verifiedDomainIdTx,
  type CollectDestination,
  type LinkCrudOutcome,
} from "./linkCrudShared";

export interface CreateLinkCoreInput extends MergedLinkOptions {
  /** Server-only preset hash, used as-is; never from client input. */
  passwordHash?: string | undefined;
  viewerUploadEnabled?: boolean | undefined;
  viewerUploadRoomFolderId?: string | null | undefined;
  dataroomNewContentPermissionPolicy?:
    DataroomNewContentPolicy | null | undefined;
  boardSectionIds?: string[] | null | undefined;
}
export interface CreateLinkCoreContext {
  organizationId: string;
  documentType: string | null;
  documentDownloadOnly?: boolean | undefined;
  userId: string;
  scope: "ALL" | "SHARED";
  dataroomIds?: string[] | null | undefined;
  linkIds?: string[] | null | undefined;
  planFeatures?:
    | {
        viewerManagedUploads?: boolean | undefined;
        documentSearch?: boolean | undefined;
        collectUploads?: boolean | undefined;
        screenFencing?: boolean | undefined;
        linkSecure?: boolean | undefined;
        emailAuthenticated?: boolean | undefined;
      }
    | undefined;
}
interface NewLinkCore {
  link: LinkRow;
  dispatch: Dispatch | null;
}
/** Personal-only documents get PERSONAL links so filters/labels stay accurate. */

export async function createLinkCore(
  tx: DbOrTx,
  rawInput: CreateLinkCoreInput,
  context: CreateLinkCoreContext,
): Promise<LinkCrudOutcome<NewLinkCore>> {
  const { organizationId } = context;
  const resolvedLinkType =
    rawInput.linkType ??
    (rawInput.dataRoomId
      ? "DATAROOM_LINK"
      : rawInput.documentId &&
          (await isPersonalOnlyDocument(
            tx,
            organizationId,
            rawInput.documentId,
          ))
        ? "DOCUMENT_PERSONAL_LINK"
        : "DOCUMENT_LINK");
  const isCollect = resolvedLinkType === "FILE_REQUEST_LINK";
  if (!isCollect) {
    if (resolvedLinkType === "DATAROOM_LINK" && !rawInput.dataRoomId) {
      return {
        ok: false,
        error: {
          code: "bad_request",
          message: "DATAROOM_LINK requires dataroomId",
        },
      };
    }
    if (
      (resolvedLinkType === "DOCUMENT_LINK" ||
        resolvedLinkType === "DOCUMENT_PERSONAL_LINK") &&
      !rawInput.documentId
    ) {
      return {
        ok: false,
        error: {
          code: "bad_request",
          message: "Document link types require documentId",
        },
      };
    }
  }
  if (isCollect && rawInput.enableAgreement === true) {
    return {
      ok: false,
      error: {
        code: "bad_request",
        message: "Agreements cannot be attached to collect links.",
      },
    };
  }
  // Direct-target parity with retarget: an agreement document served as
  // ordinary link content would skip clickwrap entirely and never record
  // an acceptance. (Room content is unaffected — this is DOCUMENT_* only.)
  if (
    !isCollect &&
    rawInput.documentId &&
    !rawInput.dataRoomId &&
    (resolvedLinkType === "DOCUMENT_LINK" ||
      resolvedLinkType === "DOCUMENT_PERSONAL_LINK")
  ) {
    const [targetDoc] = await tx
      .select({ isAgreement: document.isAgreement })
      .from(document)
      .where(
        and(
          eq(document.id, rawInput.documentId),
          eq(document.organizationId, organizationId),
        ),
      )
      .for("update");
    if (targetDoc?.isAgreement) {
      return {
        ok: false,
        error: {
          code: "bad_request",
          message: "Agreements cannot be used as link content",
        },
      };
    }
  }
  // Hard entitlement gate: a FILE_REQUEST link may not be created without the plan feature,
  // silently downgrading would lie to API clients (it degrades to a different link type).
  const canCollect =
    context.planFeatures?.collectUploads ??
    (await featureAllowed(organizationId, "collect"));
  if (isCollect) {
    if (!canCollect) {
      return {
        ok: false,
        error: {
          code: "plan_feature_unavailable",
          message: "Collect links require the Business Plus plan.",
        },
      };
    }
  }
  // The plan decides which link features may be persisted. Applied here - the single write path for links
  // - so an API caller cannot set a feature the dashboard hides. Same clamp the link form applies.
  const input = clampLinkFeatures(
    rawInput,
    await lockedPlanFeatures(organizationId),
    { dataroomLink: Boolean(rawInput.dataRoomId) && !isCollect },
  );
  const actor = {
    userId: context.userId,
    scope: context.scope,
  };
  if (!isCollect && input.dataRoomId) {
    const room = await tx.query.dataRoom.findFirst({
      columns: { id: true, isArchived: true },
      where: { id: input.dataRoomId, organizationId },
    });
    if (!room || (await roomHiddenFromActor(room.id, actor))) {
      return { ok: false, error: { code: "room_not_found" } };
    }
    if (room.isArchived) {
      return {
        ok: false,
        error: { code: "bad_request", message: ARCHIVED_DATAROOM_ERROR },
      };
    }
  }
  const finalDomainId = await verifiedDomainIdTx(
    tx,
    organizationId,
    input.domainId,
  );
  if (input.domainId && !finalDomainId) {
    return { ok: false, error: { code: "domain_not_found_or_unverified" } };
  }
  const uploadCapable = isUploadCapable({
    isCollect,
    dataRoomId: input.dataRoomId,
    viewerUploadEnabled: input.viewerUploadEnabled,
  });
  const boardSectionIds = !isCollect ? (input.boardSectionIds ?? null) : null;
  if (
    uploadCapable &&
    input.viewerManagePermissions &&
    hasDualUpdateModes(input.viewerManagePermissions)
  ) {
    return {
      ok: false,
      error: {
        code: "bad_request",
        message: "Replace and version cannot both be enabled.",
      },
    };
  }
  let manageInput = normalizeUploadManagePerms(input.viewerManagePermissions, {
    isUploadCapable: uploadCapable,
    canManageUploads: true,
  });
  if (manageInput.length > 0) {
    const canManageUploads =
      context.planFeatures?.viewerManagedUploads ??
      (await featureAllowed(organizationId, "viewerManagedUploads"));
    if (!canManageUploads) manageInput = [];
  }
  const requireVerifiedEmail = requiresVerifiedEmail({
    isCollect,
    dataRoomId: input.dataRoomId,
    viewerUploadEnabled: input.viewerUploadEnabled,
    boardSectionIds: boardSectionIds ?? undefined,
  });
  // Audience/group coupling: a groupId always means GROUP audience, and
  // GROUP without a group is a link nobody can open — reject it here
  // instead of storing a silently-public (or silently-dead) link.
  const finalAudienceType = input.groupId
    ? "GROUP"
    : (input.audienceType ?? "GENERAL");
  if (finalAudienceType === "GROUP" && !input.groupId) {
    throw new ApiError({
      code: "bad_request",
      message: "groupId is required for GROUP links",
    });
  }
  const { viewerManagePermissions, emailProtected, emailAuthenticated } =
    resolveManageEmail(
      manageInput,
      {
        emailProtected: input.emailProtected ?? true,
        emailAuthenticated: input.emailAuthenticated,
      },
      {
        requireVerifiedEmail:
          requireVerifiedEmail || finalAudienceType === "GROUP",
      },
    );
  const {
    finalEmailProtected: processedEmailProtected,
    finalEmailAuthenticated: processedEmailAuthenticated,
    finalEnableNotification,
    finalEnableAllowList: derivedEnableAllowList,
    finalEnableDenyList: derivedEnableDenyList,
  } = processEmailProtection(
    emailProtected,
    emailAuthenticated,
    // Omitted means off, matching the update coupler (no surprise mail).
    input.enableNotification ?? false,
    input.allowList,
    input.enableAllowList,
    input.denyList,
    input.enableDenyList,
  );
  const finalEmailProtected = input.enableAgreement
    ? true
    : processedEmailProtected;
  const emailAuthenticatedAllowed =
    context.planFeatures?.emailAuthenticated ??
    (await featureAllowed(organizationId, "emailAuthenticated"));
  const finalEmailAuthenticated = emailAuthenticatedAllowed
    ? processedEmailAuthenticated
    : false;
  // Clamp is authoritative over the contents-based derivation above:
  // supplying list contents must never resurrect a locked feature.
  const linkSecureAllowed =
    context.planFeatures?.linkSecure ??
    (await featureAllowed(organizationId, "linkSecure"));
  const finalEnableAllowList = linkSecureAllowed
    ? derivedEnableAllowList
    : false;
  const finalEnableDenyList = linkSecureAllowed ? derivedEnableDenyList : false;
  const hashedPassword =
    input.passwordHash ??
    (await prepLinkPwd(input.enablePassword, input.password));
  const validationResult = linkSchema.safeParse({
    name: input.name,
    description: input.description,
    documentId: isCollect ? undefined : input.documentId,
    dataRoomId: isCollect
      ? (input.fileRequestDataRoomId ?? undefined)
      : input.dataRoomId,
    isFileRequestLink: isCollect,
    emailProtected: finalEmailProtected,
    emailAuthenticated: finalEmailAuthenticated,
    allowDownload: input.allowDownload,
    enableNotification: finalEnableNotification,
    enablePassword: input.enablePassword,
    password: hashedPassword,
    enableScreenshotProtection: input.enableScreenshotProtection,
    enableScreenFencing: input.enableScreenFencing,
    expiresAt: input.expiresAt,
    enableAllowList: finalEnableAllowList,
    allowList: input.allowList,
    enableDenyList: finalEnableDenyList,
    denyList: input.denyList,
    enableCustomMetaTag: input.enableCustomMetaTag,
    enableEmbed: input.enableEmbed,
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
    organizationId,
  });
  if (!validationResult.success) {
    return {
      ok: false,
      error: {
        code: "validation_failed",
        message:
          validationResult.error.issues[0]?.message ?? "Validation failed",
      },
    };
  }
  const metaCheck = checkMetaImages(
    input.metaImage,
    input.metaFavicon,
    organizationId,
  );
  if (!metaCheck.ok) {
    return {
      ok: false,
      error: { code: metaCheck.code, message: metaCheck.message },
    };
  }
  if (input.groupId) {
    const groupCheck = await assertGroupRoomCompatible(
      tx,
      organizationId,
      input.groupId,
      input.dataRoomId ?? input.fileRequestDataRoomId ?? null,
    );
    if (!groupCheck.ok) return { ok: false, error: groupCheck.error };
  }
  const docCtx = getLinkCreateContext({
    documentType: context.documentType,
    documentDownloadOnly: context.documentDownloadOnly,
    isDataroom: Boolean(input.dataRoomId),
    fileRequestMode: isCollect,
  });
  const isPageConvertible = context.documentType
    ? isPageConvertibleType(context.documentType)
    : docCtx.isPageConvertible;
  const finalEnableWatermark =
    docCtx.isWatermarkFencingExempt || docCtx.documentDownloadOnly || isCollect
      ? false
      : (input.enableWatermark ?? false);
  const finalEnableCustomFields =
    docCtx.isMedia || !isPageConvertible
      ? false
      : (input.enableCustomFields ?? false);
  let finalEnableSearch = isCollect ? false : (input.enableSearch ?? false);
  if (finalEnableSearch) {
    finalEnableSearch =
      context.planFeatures?.documentSearch ??
      (await featureAllowed(organizationId, "documentSearch"));
  }
  let finalEnableScreenFencing =
    docCtx.isWatermarkFencingExempt || docCtx.documentDownloadOnly || isCollect
      ? false
      : (input.enableScreenFencing ?? false);
  if (finalEnableScreenFencing) {
    finalEnableScreenFencing =
      context.planFeatures?.screenFencing ??
      (await featureAllowed(organizationId, "screenFencing"));
  }
  const parsedAllowList = parseEnabledAccess(
    input.allowList,
    finalEnableAllowList,
  );
  const parsedDenyList = parseEnabledAccess(
    input.denyList,
    finalEnableDenyList,
  );
  const normalizedWatermarkConfigId =
    input.watermarkConfigId?.trim() || undefined;
  const finalWatermarkConfigId = watermarkConfigField(
    finalEnableWatermark,
    normalizedWatermarkConfigId,
    true,
  );
  await assertWatermarkConfigWrite(
    tx,
    organizationId,
    finalEnableWatermark,
    finalWatermarkConfigId,
  );
  const watermarkConfigJson = finalWatermarkConfigId
    ? undefined
    : finalEnableWatermark
      ? watermarkConfigForDb(
          buildWatermarkConfig({
            enableWatermark: finalEnableWatermark,
            watermarkText: input.watermarkText,
            watermarkIsTiled: input.watermarkIsTiled,
            watermarkPosition: input.watermarkPosition,
            watermarkRotation: input.watermarkRotation,
            watermarkColor: input.watermarkColor,
            watermarkFontSize: input.watermarkFontSize,
            watermarkOpacity: input.watermarkOpacity,
            watermarkFontFamily: input.watermarkFontFamily,
            watermarkApplyOn: input.watermarkApplyOn,
            watermarkImage: input.watermarkImage,
          }),
        )
      : undefined;
  // Enabled-but-sourceless watermarks render nothing: require text, an
  // image, or a saved config whenever the flag is on (mirrors session PATCH).
  if (finalEnableWatermark && !finalWatermarkConfigId && !watermarkConfigJson) {
    return {
      ok: false,
      error: {
        code: "bad_request",
        message:
          "Watermark requires text, an image, or a saved watermark config",
      },
    };
  }
  let linkKey: string | null = null;
  const domainIdForKey: string | null = finalDomainId;
  if (input.key?.trim()) {
    const processedKey = processSlug(input.key.trim());
    if (processedKey === null) {
      return { ok: false, error: { code: "invalid_key_format" } };
    }
    if (isReservedKeyGlobal(processedKey)) {
      return { ok: false, error: { code: "reserved_path", key: processedKey } };
    }
    if (isReservedLinkSlug(processedKey)) {
      return { ok: false, error: { code: "reserved_key", key: processedKey } };
    }
    await advisoryXactLock(tx, linkKeyLockKey(finalDomainId, processedKey));
    const existing = await tx.query.Link.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          defined(linkKeyConflictWhere(t, processedKey, finalDomainId)),
      },
    });
    if (existing) {
      return {
        ok: false,
        error: { code: "link_already_exists", key: processedKey },
      };
    }
    linkKey = processedKey;
  } else if (isCollect || domainIdForKey) {
    linkKey = nanoid(10).toLowerCase();
  }
  const linkName = input.name?.trim() || `link_${nanoid(6)}`;
  const linkDescription = normalizeLinkDescription(input.description);
  const finalAgreementDocumentId = agreementDocId(
    input.enableAgreement ?? false,
    input.agreementId,
    true,
  );
  if (input.enableAgreement && finalAgreementDocumentId) {
    await assertAgreementAttachment(
      tx,
      organizationId,
      finalAgreementDocumentId,
      {
        userId: context.userId,
        scope: context.scope,
      },
    );
  }
  const canViewerUpload = canCollect;
  const viewerUpload =
    !isCollect &&
    canViewerUpload &&
    Boolean(input.dataRoomId) &&
    Boolean(input.viewerUploadEnabled);
  const viewerUploadFolder = viewerUpload
    ? normalizeFolderId(input.viewerUploadRoomFolderId)
    : null;
  if (viewerUpload && viewerUploadFolder) {
    const folder = await activeRoomFolderInTx(
      tx,
      viewerUploadFolder,
      input.dataRoomId as string,
    );
    if (!folder)
      return { ok: false, error: { code: "collect_folder_not_in_room" } };
  }
  let collectDest: CollectDestination = {
    dataRoomId: null,
    nodeId: null,
    roomNodeId: null,
  };
  if (isCollect) {
    const checked = await assertDestination(
      tx,
      organizationId,
      actor,
      {
        dataRoomId: input.fileRequestDataRoomId || null,
        nodeId: input.fileRequestNodeId ?? null,
        roomNodeId: input.fileRequestDataRoomNodeId ?? null,
      },
      context.dataroomIds,
    );
    if (!checked.ok) return { ok: false, error: checked.error };
    collectDest = checked.dest;
  }
  const brandKitResolved = await resolveBrandKitIdInTx(
    tx,
    organizationId,
    input.brandKitId,
  );
  if (!brandKitResolved.ok) return { ok: false, error: brandKitResolved.error };
  const [link] = await tx
    .insert(Link)
    .values({
      name: linkName,
      description: linkDescription,
      documentId: isCollect ? null : input.documentId || null,
      dataRoomId: isCollect ? collectDest.dataRoomId : input.dataRoomId || null,
      fileRequestNodeId: isCollect ? collectDest.nodeId : null,
      fileRequestDataRoomNodeId: isCollect
        ? collectDest.roomNodeId
        : viewerUpload
          ? viewerUploadFolder
          : null,
      linkType: resolvedLinkType,
      key: linkKey,
      emailProtected: finalEmailProtected,
      emailAuthenticated: finalEmailAuthenticated,
      allowDownload: isCollect ? false : (input.allowDownload ?? false),
      enableNotification: finalEnableNotification,
      password: hashedPassword ?? "",
      enableScreenshotProtection: isCollect
        ? false
        : (input.enableScreenshotProtection ?? false),
      enableScreenFencing: finalEnableScreenFencing,
      enableSearch: finalEnableSearch,
      expiresAt: parseLinkExpiry(input.expiresAt),
      allowList: parsedAllowList,
      denyList: parsedDenyList,
      enableAllowList: finalEnableAllowList,
      enableDenyList: finalEnableDenyList,
      enableCustomMetaTag: input.enableCustomMetaTag ?? false,
      enableEmbed: input.enableEmbed ?? false,
      ...buildMetaTagFields(
        input.enableCustomMetaTag,
        input.metaTitle,
        input.metaDescription,
        input.metaImage,
        input.metaFavicon,
        true,
      ),
      enableAgreement: input.enableAgreement ?? false,
      agreementDocumentId: finalAgreementDocumentId,
      enableWatermark: finalEnableWatermark,
      watermarkConfigId: finalEnableWatermark
        ? (finalWatermarkConfigId ?? null)
        : null,
      watermarkConfigJson: finalEnableWatermark
        ? watermarkConfigJson
        : undefined,
      organizationId,
      audienceType: finalAudienceType,
      groupId: input.groupId || null,
      domainId: finalDomainId,
      isActive: true,
      pauseWhenMuted: input.pauseWhenMuted ?? false,
      disablePlaybackSpeedChange: input.disablePlaybackSpeedChange ?? false,
      disableFastForward: input.disableFastForward ?? false,
      brandKitId: brandKitResolved.id,
      enableIndexFile: input.enableIndexFile ?? false,
      viewerUploadEnabled: viewerUpload,
      viewerFolderUploadEnabled:
        isCollect || viewerUpload
          ? (input.viewerFolderUploadEnabled ?? false)
          : false,
      viewerManagePermissions:
        isCollect || viewerUpload ? viewerManagePermissions : [],
      ...(resolvedLinkType === "DATAROOM_LINK" && !isCollect
        ? {
            // Stored resolved: see resolveLinkNewContentPolicy.
            dataroomNewContentPermissionPolicy:
              await resolveLinkNewContentPolicy(
                tx,
                context.userId,
                input.dataroomNewContentPermissionPolicy,
              ),
          }
        : {}),
    })
    .returning();
  if (!link) {
    return { ok: false, error: { code: "failed" } };
  }
  // A viewer who tried this key before it existed cached a miss.
  await revalidateLinks(tx, [link.id]);
  if (resolvedLinkType === "DATAROOM_LINK" && link.dataRoomId) {
    const { seedPendingHidesForLink } =
      await import("@/features/sharing/server");
    await seedPendingHidesForLink(tx, {
      linkId: link.id,
      dataRoomId: link.dataRoomId,
    });
  }
  if (
    !isCollect &&
    resolvedLinkType === "DATAROOM_LINK" &&
    input.dataRoomId &&
    input.boardSectionIds !== undefined
  ) {
    const { setLinkSections } = await import("@/features/datarooms/server");
    const attached = await setLinkSections({
      linkId: link.id,
      dataRoomId: input.dataRoomId,
      sectionIds: boardSectionIds,
      tx,
    });
    if (!attached.ok) {
      // Throw so the transaction rolls back the link write too.
      throw new ApiError({
        code: "bad_request",
        message: attached.message,
      });
    }
  }
  if (link.documentId) {
    await bumpDocumentLinkCount(tx, link.documentId, 1, organizationId);
  }
  if (
    link.agreementDocumentId &&
    link.agreementDocumentId !== link.documentId
  ) {
    await bumpDocumentLinkCount(
      tx,
      link.agreementDocumentId,
      1,
      organizationId,
    );
  }
  if (input.tagIds?.length) {
    if (input.tagIds.length > MAX_TAGS_PER_ENTITY) {
      throw new ApiError({
        code: "bad_request",
        message: "Too many tags",
      });
    }
    // Every linked tag must belong to the active org — binding a foreign Tag
    // id would attach another tenant's taxonomy to this link.
    await assertTagsInOrgTx(tx, organizationId, input.tagIds);
    await tx
      .insert(LinkTag)
      .values(
        [...new Set(input.tagIds)].map((tagId) => ({ linkId: link.id, tagId })),
      );
  }
  if (finalEnableCustomFields && input.customFields?.length) {
    await tx
      .insert(CustomField)
      .values(buildCustomFields(input.customFields, link.id));
  }
  const dispatch = await buildLinkDispatch({
    tx,
    organizationId,
    action: "created",
    link,
    userId: context.userId,
  });
  return { ok: true, data: { link, dispatch } };
}
