"use server";

import { waitUntil } from "@vercel/functions";
import { nanoid } from "nanoid";

import { db, eq } from "@hvelv/db";
import { Link as LinkTable } from "@hvelv/db/schema";
import { parseEnabledAccess } from "@hvelv/shared/lib/accessList";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole, isAdmin } from "@/features/auth/shared/roles";
import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import { isPersonalOnlyDocument } from "@/features/content/server/nodes/service/helpers/libraryPlacement";
import type { DataroomNewContentPolicy } from "@/features/datarooms/server/rooms/newContentPolicy";
import {
  createLinkCore,
  updateLinkCore,
  type LinkCrudError,
  type UpdateLinkCoreInput,
} from "@/features/links/server/core/linkCrud";
import { verifiedDomainIdTx } from "@/features/links/server/core/linkCrudShared";
import { assertLinkProtectionPermission } from "@/features/links/server/links.service";
import { revalidateLinks } from "@/features/links/server/status/cacheTags";
import { type LinkWriteFields } from "@/features/links/shared/linkWriteFields";
import { normalizeLinkDescription } from "@/features/links/shared/status/linkDescription";
import {
  buildMetaTagFields,
  buildWatermarkConfig,
  processEmailProtection,
  watermarkConfigField,
  watermarkConfigForDb,
} from "@/features/links/shared/utils/linkUtils";
import {
  isRoomFolderInRoom,
  validateFileRequestDest,
} from "@/features/sharing/server/file-requests/destination/folders/validateDest";
import { normalizeFolderId } from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination";
import {
  hasDualUpdateModes,
  isDataroomViewerUpload,
  normalizeUploadFolderFlag,
  normalizeUploadManagePerms,
  resolveManageEmail,
} from "@/features/sharing/shared/file-requests/permissions/managePerms";
import { clearLinkAuth } from "@/features/viewer/server/utils/tokens/invalidateLinkAuth";
import { isDocumentAccessible } from "@/lib/api/documentOwnership";
import { publicErrorMessage } from "@/lib/api/errors";
import { auditLink, LINK_ACT } from "@/lib/audit/dataroomAdminAudit";
import { isPageConvertibleType } from "@/lib/constants/fileTypes";
import { linkActionMessages } from "@/lib/i18n/linkActionMessages";
import { serverMsgTranslator, type MsgTr } from "@/lib/i18n/serverMsgTr.server";
import { isHostedImageUrl } from "@/lib/storage/hostedImageUrl";
import { discardUploadedImages, uploadImage } from "@/lib/storage/imageStore";
import {
  deleteStoredWatermarkImage,
  uploadWatermarkImage,
  willUploadWatermarkImage,
} from "@/lib/utils/watermark/watermarkImageUpload";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

import { getLink as getLinkAction } from "./getLink";
import { duplicateLink as duplicateLinkAction } from "./linkManageDuplicate";
import {
  archiveLink as archiveLinkAction,
  renameLink as renameLinkAction,
  toggleLinkActive as toggleLinkActiveAction,
} from "./linkManageLifecycle";
import { retargetLinkDocument as retargetLinkDocumentAction } from "./linkManageRetarget";
import { generatePreviewToken as generatePreviewTokenAction } from "./linkManageToken";
import { listLinkSections as listLinkSectionsAction } from "./listSections";
import { updateRoomNewFilesPolicy as updateRoomNewFilesPolicyAction } from "./roomNewFilesPolicy";
import { prepareLinkParams } from "./validateCreateParams";

function mapLinkCrudError(translate: MsgTr, error: LinkCrudError): string {
  switch (error.code) {
    case "invalid_key_format":
      return translate(linkActionMessages.invalidKeyFormat);
    case "reserved_path":
      return translate(linkActionMessages.reservedPath, { key: error.key });
    case "reserved_key":
      return translate(linkActionMessages.reservedKey, { key: error.key });
    case "link_already_exists":
      return translate(linkActionMessages.linkAlreadyExists);
    case "domain_not_found_or_unverified":
      return translate(linkActionMessages.domainNotFoundOrUnverified);
    case "link_not_found":
      return translate(linkActionMessages.linkNotFound);
    case "collect_room_not_found":
      return translate(linkActionMessages.dataRoomNotFound);
    case "room_not_found":
      return translate(linkActionMessages.dataRoomNotFoundOrDenied);
    case "collect_folder_not_found":
      return translate(linkActionMessages.folderNotFound);
    case "collect_folder_not_in_room":
      return translate(linkActionMessages.folderNotInSelectedDataRoom);
    case "collect_destination_both":
      return translate(linkActionMessages.collectDestinationBoth);
    case "collect_room_required":
      return translate(linkActionMessages.selectRoomRequired);
    case "group_not_found":
      return translate(linkActionMessages.groupNotFound);
    case "group_room_mismatch":
      return translate(linkActionMessages.groupRoomMismatch);
    case "validation_failed":
    case "plan_feature_unavailable":
    case "forbidden":
    case "bad_request":
      return error.message;
    case "failed":
    case "group_archived":
    default:
      return translate(linkActionMessages.failedCreateLink);
  }
}

interface LinkUpsertOptions extends LinkWriteFields {
  linkId?: string | undefined;
  name?: string | undefined;
  description?: string | undefined;
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  enableEmbed?: boolean | undefined;
  organizationId: string;
  // Consumed by the action middleware's idempotency layer, not the schema.
  idempotencyKey?: string | undefined;
  audienceType?: "GENERAL" | "GROUP" | "TEAM" | undefined;
  groupId?: string | undefined;
  domainId?: string | null | undefined;
  key?: string | undefined;
  isFileRequestLink?: boolean | undefined;
  fileRequestNodeId?: string | null | undefined;
  fileRequestDataRoomId?: string | null | undefined;
  fileRequestDataRoomNodeId?: string | null | undefined;
  viewerFolderUploadEnabled?: boolean | undefined;
  viewerManagePermissions?: string[] | undefined;
  viewerUploadEnabled?: boolean | undefined;
  viewerUploadRoomFolderId?: string | null | undefined;
  dataroomNewContentPermissionPolicy?:
    DataroomNewContentPolicy | null | undefined;
  boardSectionIds?: string[] | null | undefined;
}

type LinkUploadUpdate = Pick<
  UpdateLinkCoreInput,
  | "fileRequestDataRoomId"
  | "fileRequestNodeId"
  | "fileRequestDataRoomNodeId"
  | "viewerFolderUploadEnabled"
  | "viewerManagePermissions"
  | "viewerUploadEnabled"
  | "viewerUploadRoomFolderId"
>;

export const createOrUpdateLink = withActionAuthAndOrg<
  LinkUpsertOptions,
  {
    id: string;
    name?: string | null | undefined;
    key?: string | null | undefined;
  }
>(
  async (
    context: OrgActionContext,
    params: LinkUpsertOptions,
  ): Promise<
    ActionOutcome<{
      id: string;
      name?: string | null | undefined;
      key?: string | null | undefined;
    }>
  > => {
    const {
      linkId,
      name,
      description,
      documentId,
      dataRoomId,
      tagIds,
      emailProtected,
      emailAuthenticated,
      allowDownload,
      enableNotification,
      enablePassword,
      password,
      enableScreenshotProtection,
      enableScreenFencing,
      enableSearch,
      enableEmbed,
      expiresAt,
      enableAllowList,
      allowList,
      enableDenyList,
      denyList,
      enableCustomMetaTag,
      metaTitle,
      metaDescription,
      metaImage,
      metaFavicon,
      enableAgreement,
      agreementId,
      enableWatermark,
      watermarkConfigId,
      watermarkText,
      watermarkImage,
      watermarkIsTiled,
      watermarkPosition,
      watermarkRotation,
      watermarkColor,
      watermarkFontSize,
      watermarkOpacity,
      watermarkFontFamily,
      watermarkApplyOn,
      enableCustomFields,
      customFields,
      audienceType,
      groupId,
      domainId,
      key,
      pauseWhenMuted,
      disablePlaybackSpeedChange,
      disableFastForward,
      brandKitId,
      enableIndexFile,
      isFileRequestLink,
      fileRequestNodeId: fileRequestNodeIdParam,
      fileRequestDataRoomId,
      fileRequestDataRoomNodeId,
      viewerFolderUploadEnabled,
      viewerManagePermissions,
      viewerUploadEnabled,
      viewerUploadRoomFolderId,
      dataroomNewContentPermissionPolicy,
      boardSectionIds,
    } = params;

    const translate = await serverMsgTranslator();
    const messages = linkActionMessages;

    const finalOrganizationId = context.organization.id;

    const [canCollect, canIndexFile, canManageUploads, canScreenFencing] =
      await Promise.all([
        featureAllowed(finalOrganizationId, "collect"),
        featureAllowed(finalOrganizationId, "indexFile"),
        featureAllowed(finalOrganizationId, "viewerManagedUploads"),
        featureAllowed(finalOrganizationId, "screenFencing"),
      ]);
    // Same protection field-map as the v1 service: touching protection
    // Protection gating uses the effective-diff check below (real prev values), not this raw assert:
    // full-form saves always include protection fields and would block roles without links:protection.
    if (!linkId) {
      try {
        assertLinkProtectionPermission(
          { role: context.role },
          { ...params, password: enablePassword ? password : undefined },
          "create",
        );
      } catch (error) {
        return {
          success: false,
          error:
            error instanceof Error
              ? error.message
              : "You do not have permission to update these fields",
        };
      }
    }
    // Hard entitlement gate on create (mirrors core/bulk/v1): never silently
    // downgrade a collect attempt into a document/room link. Updates of
    // existing collect links keep flowing (core gates only conversions).
    if (!linkId && isFileRequestLink && !canCollect) {
      return {
        success: false,
        error: "Collect links require the Business Plus plan.",
      };
    }
    const isCollectLink = Boolean(isFileRequestLink) && canCollect;
    // Upload links require verified email.
    const isDataroomUpload = isDataroomViewerUpload({
      isCollect: isCollectLink,
      dataRoomId,
      viewerUploadEnabled,
    });
    const isUploadCapable = isCollectLink || isDataroomUpload;
    if (
      isUploadCapable &&
      viewerManagePermissions &&
      hasDualUpdateModes(viewerManagePermissions)
    ) {
      return {
        success: false,
        error: translate(messages.replaceAndVersionBoth),
      };
    }
    const {
      viewerManagePermissions: managePerms,
      emailProtected: coupledProtected,
      emailAuthenticated: coupledAuth,
    } = resolveManageEmail(
      normalizeUploadManagePerms(viewerManagePermissions, {
        isUploadCapable,
        canManageUploads,
      }),
      {
        emailProtected,
        emailAuthenticated,
      },
      { requireVerifiedEmail: isUploadCapable },
    );
    const {
      finalEmailProtected,
      finalEmailAuthenticated,
      finalEnableNotification,
      finalEnableAllowList,
      finalEnableDenyList,
    } = processEmailProtection(
      coupledProtected,
      coupledAuth,
      enableNotification,
      allowList,
      enableAllowList,
      denyList,
      enableDenyList,
    );

    const validated = await prepareLinkParams({
      linkId,
      organizationId: finalOrganizationId,
      enablePassword,
      password,
      name,
      description,
      documentId,
      dataRoomId,
      isFileRequestLink: Boolean(isFileRequestLink),
      emailProtected: finalEmailProtected,
      emailAuthenticated: finalEmailAuthenticated,
      allowDownload,
      enableNotification: finalEnableNotification,
      enableScreenshotProtection,
      enableScreenFencing: enableScreenFencing && canScreenFencing,
      expiresAt,
      enableAllowList: finalEnableAllowList,
      allowList,
      enableDenyList: finalEnableDenyList,
      denyList,
      enableCustomMetaTag,
      metaTitle,
      metaDescription,
      metaImage,
      metaFavicon,
      enableAgreement,
      agreementId,
      enableWatermark,
      watermarkConfigId,
      watermarkText,
      watermarkImage,
      watermarkIsTiled,
      watermarkPosition,
      watermarkRotation,
      watermarkColor,
      watermarkFontSize,
      watermarkOpacity,
      watermarkFontFamily,
      watermarkApplyOn,
      enableCustomFields,
      customFields,
      organizationIdParam: finalOrganizationId,
      translate,
    });
    if (!validated.ok) {
      return { success: false, error: validated.error };
    }
    const hashedPassword = validated.hashedPassword;

    const isFileRequest = isCollectLink;
    // managePerms is already gated to upload-capable links above.
    const isUpload = isFileRequest || isDataroomUpload;
    const uploadFolderEnabled = normalizeUploadFolderFlag(
      viewerFolderUploadEnabled,
      isUpload && (isFileRequest ? true : canCollect),
    );

    let resolvedLinkType:
      | "DOCUMENT_LINK"
      | "DATAROOM_LINK"
      | "DOCUMENT_PERSONAL_LINK"
      | "FILE_REQUEST_LINK" = "DOCUMENT_LINK";

    let collectDataRoomId: string | null = null;
    let fileRequestNodeId: string | null = null;
    let fileRequestDrFolderId: string | null = null;
    let effectiveDocumentId: string | undefined = documentId;

    if (isFileRequest) {
      resolvedLinkType = "FILE_REQUEST_LINK";
      effectiveDocumentId = undefined;
      const validated = await validateFileRequestDest(
        finalOrganizationId,
        {
          fileRequestNodeId: fileRequestNodeIdParam ?? null,
          fileRequestDataRoomId: fileRequestDataRoomId ?? null,
          fileRequestDataRoomNodeId: fileRequestDataRoomNodeId ?? null,
        },
        {
          collectDestinationBoth: translate(messages.collectDestinationBoth),
          selectRoomRequired: translate(messages.selectRoomRequired),
          dataRoomNotFound: translate(messages.dataRoomNotFound),
          folderNotInSelectedDataRoom: translate(
            messages.folderNotInSelectedDataRoom,
          ),
          folderNotFound: translate(messages.folderNotFound),
        },
      );
      if (!validated.success) {
        return { success: false, error: validated.error };
      }
      collectDataRoomId = validated.destination.fileRequestDataRoomId;
      fileRequestNodeId = validated.destination.fileRequestNodeId;
      fileRequestDrFolderId = validated.destination.fileRequestDataRoomNodeId;
    } else if (dataRoomId) {
      resolvedLinkType = "DATAROOM_LINK";
    } else if (
      documentId &&
      (await isPersonalOnlyDocument(db, finalOrganizationId, documentId))
    ) {
      resolvedLinkType = "DOCUMENT_PERSONAL_LINK";
    } else {
      resolvedLinkType = "DOCUMENT_LINK";
    }

    let viewerUpload = false;
    let viewerUploadFolder: string | null = null;
    if (!isFileRequest && dataRoomId && canCollect) {
      viewerUpload = Boolean(viewerUploadEnabled);
      if (viewerUpload) {
        const rawFolder = normalizeFolderId(viewerUploadRoomFolderId);
        if (rawFolder) {
          const folderOk = await isRoomFolderInRoom(rawFolder, dataRoomId);
          if (!folderOk) {
            return {
              success: false,
              error: translate(messages.folderNotInDataRoom),
            };
          }
          viewerUploadFolder = rawFolder;
        }
      }
    }

    let documentType: string | null = null;
    let documentDownloadOnly = false;
    if (effectiveDocumentId) {
      const documentRow = await db.query.document.findFirst({
        columns: {
          type: true,
          downloadOnly: true,
          ownerId: true,
        },
        where: {
          id: effectiveDocumentId,
          organizationId: finalOrganizationId,
          status: "active",
        },
      });

      if (!documentRow) {
        return {
          success: false,
          error: translate(messages.documentNotFoundOrDenied),
        };
      }

      const canAccessDocument = await isDocumentAccessible({
        organizationId: finalOrganizationId,
        documentId: effectiveDocumentId,
        userId: context.user.id,
        scope: contentScopeForRole(context.role),
        document: {
          ownerId: documentRow.ownerId,
        },
      });
      if (!canAccessDocument) {
        return {
          success: false,
          error: translate(messages.documentNotFoundOrDenied),
        };
      }

      documentType = documentRow.type;
      documentDownloadOnly = documentRow.downloadOnly;
    }

    // Download-only docs are unusable through a link without downloads.
    const finalAllowDownload = documentDownloadOnly ? true : allowDownload;

    const isMediaFile = documentType === "video" || documentType === "audio";
    const finalEnableWatermark = isFileRequest
      ? false
      : isMediaFile
        ? false
        : (enableWatermark ?? false);

    const isPageConvertible = documentType
      ? isPageConvertibleType(documentType)
      : false;
    const finalEnableCustomFields = isFileRequest
      ? false
      : isMediaFile || !isPageConvertible
        ? false
        : (enableCustomFields ?? false);

    let finalEnableSearch = isFileRequest ? false : (enableSearch ?? false);
    if (finalEnableSearch) {
      finalEnableSearch = await featureAllowed(
        finalOrganizationId,
        "documentSearch",
      );
    }

    // BusinessPlus+. Weakens-veil companions stay on; warnings surface instead.
    const finalEnableScreenFencing =
      isFileRequest || !canScreenFencing
        ? false
        : (enableScreenFencing ?? false);

    const parsedAllowList = parseEnabledAccess(allowList, finalEnableAllowList);
    const parsedDenyList = parseEnabledAccess(denyList, finalEnableDenyList);

    const normalizedWatermarkConfigId = watermarkConfigId?.trim() || undefined;

    const finalWatermarkConfigId = watermarkConfigField(
      finalEnableWatermark,
      normalizedWatermarkConfigId,
      true,
    );

    const resolvedWatermarkImage = await uploadWatermarkImage(
      finalEnableWatermark ? watermarkImage : undefined,
      finalOrganizationId,
    );

    const watermarkConfigJson = finalWatermarkConfigId
      ? undefined
      : finalEnableWatermark
        ? watermarkConfigForDb(
            buildWatermarkConfig({
              enableWatermark: finalEnableWatermark,
              watermarkText,
              watermarkIsTiled,
              watermarkPosition,
              watermarkRotation,
              watermarkColor,
              watermarkFontSize,
              watermarkOpacity,
              watermarkFontFamily,
              watermarkApplyOn,
              watermarkImage: resolvedWatermarkImage,
            }),
          )
        : undefined;

    const resolvedWatermarkConfigId = finalWatermarkConfigId ?? null;

    const finalDomainId = await verifiedDomainIdTx(
      db,
      finalOrganizationId,
      domainId,
    );
    if (domainId && !finalDomainId) {
      return {
        success: false,
        error: translate(messages.domainNotFoundOrUnverified),
      };
    }

    let resolvedBrandKitId: string | null = null;
    if (brandKitId?.trim()) {
      const kit = await db.query.BrandKit.findFirst({
        columns: { id: true },
        where: {
          id: brandKitId.trim(),
          organizationId: finalOrganizationId,
        },
      });
      if (!kit) {
        return { success: false, error: "Brand kit not found" };
      }
      resolvedBrandKitId = kit.id;
    }

    // Uploads made by this call; a failed write leaves them unreferenced.
    const uploadedObjectUrls: string[] = [];
    // Past the write the row owns the objects, so a later failure must not
    // delete them.
    let linkWritten = false;
    if (
      willUploadWatermarkImage(watermarkImage) &&
      resolvedWatermarkImage?.url
    ) {
      uploadedObjectUrls.push(resolvedWatermarkImage.url);
    }

    try {
      if (linkId) {
        const existingLink = await db.query.Link.findFirst({
          columns: {
            id: true,
            linkType: true,
            enableCustomMetaTag: true,
            metaTitle: true,
            metaDescription: true,
            metaImage: true,
            metaFavicon: true,
            watermarkConfigJson: true,
            // Real previous values for the protection diff-gate below.
            password: true,
            expiresAt: true,
            emailProtected: true,
            emailAuthenticated: true,
            allowList: true,
            denyList: true,
            enableAllowList: true,
            enableDenyList: true,
            allowDownload: true,
            enableScreenshotProtection: true,
            enableScreenFencing: true,
            enableAgreement: true,
            agreementDocumentId: true,
            enableWatermark: true,
            watermarkConfigId: true,
            brandKitId: true,
            viewerUploadEnabled: true,
            viewerFolderUploadEnabled: true,
            viewerManagePermissions: true,
            dataroomNewContentPermissionPolicy: true,
            pauseWhenMuted: true,
            disablePlaybackSpeedChange: true,
            disableFastForward: true,
            audienceType: true,
            groupId: true,
            domainId: true,
            key: true,
          },
          where: { id: linkId, organizationId: finalOrganizationId },
        });

        if (!existingLink) {
          return {
            success: false,
            error: translate(messages.linkNotFound),
          };
        }

        if (isFileRequest && existingLink.linkType !== "FILE_REQUEST_LINK") {
          return {
            success: false,
            error: translate(messages.notCollectLink),
          };
        }
        const isExistingCollect = existingLink.linkType === "FILE_REQUEST_LINK";

        let uploadedMetaImage = metaImage;
        let uploadedMetaFavicon = metaFavicon;
        let imageUploadError: string | null = null;

        if (enableCustomMetaTag && finalOrganizationId) {
          const uploaded: string[] = [];
          try {
            if (metaImage) {
              uploadedMetaImage = await uploadImage({
                imageSource: metaImage,
                organizationId: finalOrganizationId,
                imageType: "metadata",
                imageSubtype: "metaImage",
                identifier: linkId,
              });
              if (uploadedMetaImage !== metaImage.trim())
                uploaded.push(uploadedMetaImage);
            }

            if (metaFavicon) {
              uploadedMetaFavicon = await uploadImage({
                imageSource: metaFavicon,
                organizationId: finalOrganizationId,
                imageType: "metadata",
                imageSubtype: "metaFavicon",
                identifier: linkId,
              });
              if (uploadedMetaFavicon !== metaFavicon.trim())
                uploaded.push(uploadedMetaFavicon);
            }
            uploadedObjectUrls.push(...uploaded);
          } catch (error) {
            // A half-finished upload is garbage: the row keeps its old images.
            await discardUploadedImages(uploaded, finalOrganizationId);
            console.error(
              "Failed to upload metadata images for link:",
              linkId,
              error,
            );
            imageUploadError = translate(messages.imageUploadKeepPrevious);
            uploadedMetaImage = existingLink.metaImage ?? undefined;
            uploadedMetaFavicon = existingLink.metaFavicon ?? undefined;
          }
        }

        // Delete replaced objects only after the write succeeds; a failed write
        // must leave the current image alive.
        const replacedImageUrls: string[] = [];
        if (finalOrganizationId && !imageUploadError) {
          if (
            existingLink.metaImage &&
            existingLink.metaImage !== uploadedMetaImage &&
            isHostedImageUrl(existingLink.metaImage)
          ) {
            replacedImageUrls.push(existingLink.metaImage);
          }
          if (
            existingLink.metaFavicon &&
            existingLink.metaFavicon !== uploadedMetaFavicon &&
            isHostedImageUrl(existingLink.metaFavicon)
          ) {
            replacedImageUrls.push(existingLink.metaFavicon);
          }
        }

        const previousWatermarkImage = (
          existingLink.watermarkConfigJson as {
            image?: { url?: string | undefined } | undefined;
          } | null
        )?.image;
        const replacedWatermarkImage =
          finalOrganizationId &&
          previousWatermarkImage?.url &&
          watermarkConfigJson?.image?.url !== previousWatermarkImage.url
            ? previousWatermarkImage
            : null;

        const linkName = name?.trim() || `link_${nanoid(6)}`;

        // Omit upload caps unless the caller sent upload params;
        // a name-only edit never wipes them.
        const uploadTouched =
          viewerUploadEnabled !== undefined ||
          viewerUploadRoomFolderId !== undefined ||
          viewerFolderUploadEnabled !== undefined ||
          viewerManagePermissions !== undefined;

        let uploadUpdates: Partial<LinkUploadUpdate> = {};
        if (
          uploadTouched &&
          (isFileRequest || isExistingCollect || dataRoomId)
        ) {
          if (isExistingCollect && !isFileRequest) {
            // Existing collect on downgrade: apply only sent fields
            // (core preserves stored values for omitted destination).
            const destParamsPresent =
              fileRequestNodeIdParam !== undefined ||
              fileRequestDataRoomId !== undefined ||
              fileRequestDataRoomNodeId !== undefined;
            if (destParamsPresent) {
              const validated = await validateFileRequestDest(
                finalOrganizationId,
                {
                  fileRequestNodeId: fileRequestNodeIdParam ?? null,
                  fileRequestDataRoomId: fileRequestDataRoomId ?? null,
                  fileRequestDataRoomNodeId: fileRequestDataRoomNodeId ?? null,
                },
                {
                  collectDestinationBoth: translate(
                    messages.collectDestinationBoth,
                  ),
                  selectRoomRequired: translate(messages.selectRoomRequired),
                  dataRoomNotFound: translate(messages.dataRoomNotFound),
                  folderNotInSelectedDataRoom: translate(
                    messages.folderNotInSelectedDataRoom,
                  ),
                  folderNotFound: translate(messages.folderNotFound),
                },
              );
              if (!validated.success) {
                return { success: false, error: validated.error };
              }
              uploadUpdates = {
                fileRequestDataRoomId:
                  validated.destination.fileRequestDataRoomId,
                fileRequestNodeId: validated.destination.fileRequestNodeId,
                fileRequestDataRoomNodeId:
                  validated.destination.fileRequestDataRoomNodeId,
              };
            }
            if (viewerFolderUploadEnabled !== undefined) {
              uploadUpdates.viewerFolderUploadEnabled =
                viewerFolderUploadEnabled;
            }
            if (viewerManagePermissions !== undefined) {
              uploadUpdates.viewerManagePermissions =
                normalizeUploadManagePerms(viewerManagePermissions, {
                  isUploadCapable: true,
                  canManageUploads,
                });
            }
          } else if (isFileRequest) {
            uploadUpdates = {
              fileRequestDataRoomId: collectDataRoomId,
              fileRequestNodeId,
              fileRequestDataRoomNodeId: fileRequestDrFolderId,
              viewerFolderUploadEnabled: uploadFolderEnabled,
              viewerManagePermissions: managePerms,
            };
          } else {
            uploadUpdates = {
              viewerUploadEnabled: viewerUpload,
              viewerUploadRoomFolderId: viewerUpload
                ? viewerUploadFolder
                : null,
              viewerFolderUploadEnabled: viewerUpload
                ? uploadFolderEnabled
                : false,
              viewerManagePermissions: viewerUpload ? managePerms : [],
            };
          }
        }

        // Truly partial: include a field only when its param was sent, so omissions leave stored
        // values untouched (gate below relies on updateInput gaps meaning "unchanged").
        const emailTouched =
          emailProtected !== undefined ||
          emailAuthenticated !== undefined ||
          enableNotification !== undefined ||
          allowList !== undefined ||
          denyList !== undefined ||
          enableAllowList !== undefined ||
          enableDenyList !== undefined ||
          viewerUploadEnabled !== undefined ||
          viewerManagePermissions !== undefined;
        const listTouched =
          allowList !== undefined ||
          denyList !== undefined ||
          enableAllowList !== undefined ||
          enableDenyList !== undefined;
        const metaTouched =
          enableCustomMetaTag !== undefined ||
          metaTitle !== undefined ||
          metaDescription !== undefined ||
          metaImage !== undefined ||
          metaFavicon !== undefined;
        const watermarkTouched =
          enableWatermark !== undefined ||
          watermarkConfigId !== undefined ||
          watermarkText !== undefined ||
          watermarkImage !== undefined ||
          watermarkIsTiled !== undefined ||
          watermarkPosition !== undefined ||
          watermarkRotation !== undefined ||
          watermarkColor !== undefined ||
          watermarkFontSize !== undefined ||
          watermarkOpacity !== undefined ||
          watermarkFontFamily !== undefined ||
          watermarkApplyOn !== undefined;
        const updateInput: UpdateLinkCoreInput = {
          ...(name !== undefined ? { name: linkName } : {}),
          ...(description !== undefined
            ? { description: normalizeLinkDescription(description) }
            : {}),
          key,
          // Truly partial: omitted params leave stored values untouched;
          // clearing domain/brand/password requires an explicit value.
          ...(domainId !== undefined ? { domainId: finalDomainId } : {}),
          ...(dataRoomId !== undefined ? { dataRoomId } : {}),
          // Omit on partial edits: core treats undefined as "unchanged"
          // (and re-derives DOCUMENT_* placement types itself).
          ...(documentId || dataRoomId ? { linkType: resolvedLinkType } : {}),
          ...(emailTouched
            ? {
                emailProtected: finalEmailProtected,
                emailAuthenticated: finalEmailAuthenticated,
                enableNotification: finalEnableNotification,
              }
            : {}),
          ...(allowDownload !== undefined
            ? { allowDownload: finalAllowDownload ?? false }
            : {}),
          ...(hashedPassword !== undefined ? { password: hashedPassword } : {}),
          ...(enableScreenshotProtection !== undefined
            ? {
                enableScreenshotProtection: isFileRequest
                  ? false
                  : enableScreenshotProtection,
              }
            : {}),
          ...(enableScreenFencing !== undefined
            ? { enableScreenFencing: finalEnableScreenFencing }
            : {}),
          ...(enableSearch !== undefined
            ? { enableSearch: finalEnableSearch }
            : {}),
          ...(enableEmbed !== undefined ? { enableEmbed } : {}),
          ...(expiresAt !== undefined ? { expiresAt } : {}),
          ...(listTouched
            ? {
                ...(allowList !== undefined
                  ? { allowList: parsedAllowList }
                  : {}),
                ...(denyList !== undefined ? { denyList: parsedDenyList } : {}),
                enableAllowList: finalEnableAllowList,
                enableDenyList: finalEnableDenyList,
              }
            : {}),
          ...(metaTouched
            ? {
                enableCustomMetaTag:
                  enableCustomMetaTag ??
                  existingLink.enableCustomMetaTag ??
                  false,
                ...(metaTitle !== undefined ? { metaTitle } : {}),
                ...(metaDescription !== undefined ? { metaDescription } : {}),
                ...(metaImage !== undefined && enableCustomMetaTag
                  ? { metaImage: uploadedMetaImage }
                  : {}),
                ...(metaFavicon !== undefined && enableCustomMetaTag
                  ? { metaFavicon: uploadedMetaFavicon }
                  : {}),
              }
            : {}),
          ...(enableAgreement !== undefined || agreementId !== undefined
            ? {
                ...(enableAgreement !== undefined
                  ? { enableAgreement }
                  : agreementId !== undefined
                    ? { enableAgreement: true }
                    : {}),
                ...(agreementId !== undefined ? { agreementId } : {}),
              }
            : {}),
          ...(watermarkTouched
            ? {
                ...(enableWatermark !== undefined
                  ? { enableWatermark: finalEnableWatermark }
                  : {}),
                ...(watermarkConfigId !== undefined
                  ? {
                      watermarkConfigId: finalEnableWatermark
                        ? resolvedWatermarkConfigId
                        : null,
                    }
                  : {}),
                ...(watermarkText !== undefined ||
                watermarkImage !== undefined ||
                watermarkIsTiled !== undefined ||
                watermarkPosition !== undefined ||
                watermarkRotation !== undefined ||
                watermarkColor !== undefined ||
                watermarkFontSize !== undefined ||
                watermarkOpacity !== undefined ||
                watermarkFontFamily !== undefined ||
                watermarkApplyOn !== undefined
                  ? {
                      watermarkConfigJson: finalEnableWatermark
                        ? watermarkConfigJson
                        : undefined,
                    }
                  : {}),
              }
            : {}),
          ...(audienceType ? { audienceType } : {}),
          ...(groupId !== undefined ? { groupId: groupId || null } : {}),
          ...(pauseWhenMuted !== undefined ? { pauseWhenMuted } : {}),
          ...(disablePlaybackSpeedChange !== undefined
            ? { disablePlaybackSpeedChange }
            : {}),
          ...(disableFastForward !== undefined ? { disableFastForward } : {}),
          ...(brandKitId !== undefined
            ? { brandKitId: resolvedBrandKitId }
            : {}),
          ...(enableIndexFile !== undefined
            ? { enableIndexFile: canIndexFile && enableIndexFile }
            : {}),
          ...(enableCustomFields !== undefined || customFields !== undefined
            ? {
                customFieldsEnabled: finalEnableCustomFields,
                ...(customFields !== undefined ? { customFields } : {}),
              }
            : {}),
          tagIds,
          ...uploadUpdates,
          ...(boardSectionIds !== undefined ? { boardSectionIds } : {}),
          dataroomNewContentPermissionPolicy:
            resolvedLinkType === "DATAROOM_LINK" && !isFileRequest
              ? dataroomNewContentPermissionPolicy
              : undefined,
        };

        // Protection gate lives in the core under lock
        // (protectionDiffError); a pre-tx snapshot diff here would be a
        // second, racy copy. Failure path below discards uploaded images.
        const updatedLinkResult = await db.transaction((tx) =>
          updateLinkCore(tx, linkId, updateInput, {
            organizationId: finalOrganizationId,
            userId: context.user.id,
            scope: contentScopeForRole(context.role),
            canManageProtection: isAdmin(context.role),
            planFeatures: {
              viewerManagedUploads: canManageUploads,
              screenFencing: canScreenFencing,
              collectUploads: canCollect,
            },
          }),
        );

        if (!updatedLinkResult.ok) {
          await discardUploadedImages(uploadedObjectUrls, finalOrganizationId);
          return {
            success: false,
            error: mapLinkCrudError(translate, updatedLinkResult.error),
          };
        }
        linkWritten = true;

        const updatedLink = updatedLinkResult.data.link;

        await discardUploadedImages(replacedImageUrls, finalOrganizationId);
        if (replacedWatermarkImage) {
          await deleteStoredWatermarkImage(
            replacedWatermarkImage,
            finalOrganizationId,
          );
        }

        if (updatedLinkResult.data.policyChanged) {
          await clearLinkAuth(updatedLink.id);
        }

        enqueueWebhooks(finalOrganizationId, updatedLinkResult.data.dispatch);

        auditLink(
          finalOrganizationId,
          context.user,
          updatedLink,
          LINK_ACT.updated,
        );

        return {
          success: true,
          data: {
            id: updatedLink.id,
            name: updatedLink.name,
            key: updatedLink.key,
          },
          ...(imageUploadError ? { warning: imageUploadError } : {}),
        };
      }
      const newLinkResult = await db.transaction((tx) =>
        createLinkCore(
          tx,
          {
            name,
            description: normalizeLinkDescription(description),
            documentId: isFileRequest ? undefined : documentId,
            dataRoomId: isFileRequest ? undefined : dataRoomId,
            groupId,
            tagIds,
            emailProtected,
            emailAuthenticated,
            allowDownload: finalAllowDownload,
            enableNotification,
            enablePassword,
            password,
            enableScreenshotProtection,
            enableScreenFencing: finalEnableScreenFencing,
            enableSearch: finalEnableSearch,
            enableEmbed,
            expiresAt,
            enableAllowList,
            allowList,
            enableDenyList,
            denyList,
            enableCustomMetaTag,
            metaTitle,
            metaDescription,
            metaImage,
            metaFavicon,
            enableAgreement,
            agreementId,
            enableWatermark,
            watermarkConfigId,
            watermarkText,
            watermarkImage: resolvedWatermarkImage,
            watermarkIsTiled,
            watermarkPosition,
            watermarkRotation,
            watermarkColor,
            watermarkFontSize,
            watermarkOpacity,
            watermarkFontFamily,
            watermarkApplyOn,
            enableCustomFields,
            customFields,
            audienceType,
            domainId: domainId ?? undefined,
            key,
            pauseWhenMuted,
            disablePlaybackSpeedChange,
            disableFastForward,
            brandKitId: resolvedBrandKitId,
            enableIndexFile: canIndexFile && (enableIndexFile ?? false),
            linkType: resolvedLinkType,
            fileRequestNodeId: isFileRequest ? fileRequestNodeId : null,
            fileRequestDataRoomId: isFileRequest
              ? collectDataRoomId
              : undefined,
            fileRequestDataRoomNodeId: isFileRequest
              ? fileRequestDrFolderId
              : viewerUpload
                ? viewerUploadFolder
                : null,
            viewerFolderUploadEnabled: uploadFolderEnabled,
            viewerManagePermissions: managePerms,
            viewerUploadEnabled:
              !isFileRequest && dataRoomId ? viewerUpload : false,
            viewerUploadRoomFolderId:
              !isFileRequest && dataRoomId && viewerUpload
                ? viewerUploadFolder
                : null,
            boardSectionIds: isFileRequest
              ? undefined
              : (boardSectionIds ?? null),
            dataroomNewContentPermissionPolicy:
              resolvedLinkType === "DATAROOM_LINK" && !isFileRequest
                ? (dataroomNewContentPermissionPolicy ?? null)
                : undefined,
          },
          {
            organizationId: finalOrganizationId,
            documentType,
            documentDownloadOnly,
            userId: context.user.id,
            scope: contentScopeForRole(context.role),
            planFeatures: {
              screenFencing: canScreenFencing,
              collectUploads: canCollect,
            },
          },
        ),
      );

      if (!newLinkResult.ok) {
        await discardUploadedImages(uploadedObjectUrls, finalOrganizationId);
        return {
          success: false,
          error: mapLinkCrudError(translate, newLinkResult.error),
        };
      }
      linkWritten = true;

      enqueueWebhooks(finalOrganizationId, newLinkResult.data.dispatch);

      const newLink = newLinkResult.data.link;

      auditLink(finalOrganizationId, context.user, newLink, LINK_ACT.created);

      if (newLink.linkType === "FILE_REQUEST_LINK") {
        try {
          const { notifyCollectCreated } =
            await import("@/lib/emails/notifyCollectCreated");
          waitUntil(
            notifyCollectCreated({
              linkId: newLink.id,
              organizationId: finalOrganizationId,
              actorUserId: context.user.id,
              createdAt: newLink.createdAt,
            }).catch((error: unknown) =>
              console.error(
                "Failed to send collect link created email:",
                error,
              ),
            ),
          );
        } catch (error) {
          console.error("Failed to send collect link created email:", error);
        }
      }

      let uploadedMetaImage = metaImage;
      let uploadedMetaFavicon = metaFavicon;
      let imageUploadError: string | null = null;

      if (enableCustomMetaTag && finalOrganizationId) {
        const uploaded: string[] = [];
        try {
          if (metaImage) {
            uploadedMetaImage = await uploadImage({
              imageSource: metaImage,
              organizationId: finalOrganizationId,
              imageType: "metadata",
              imageSubtype: "metaImage",
              identifier: newLink.id,
            });
            if (uploadedMetaImage !== metaImage.trim())
              uploaded.push(uploadedMetaImage);
          }

          if (metaFavicon) {
            uploadedMetaFavicon = await uploadImage({
              imageSource: metaFavicon,
              organizationId: finalOrganizationId,
              imageType: "metadata",
              imageSubtype: "metaFavicon",
              identifier: newLink.id,
            });
            if (uploadedMetaFavicon !== metaFavicon.trim())
              uploaded.push(uploadedMetaFavicon);
          }

          if (
            uploadedMetaImage !== metaImage ||
            uploadedMetaFavicon !== metaFavicon
          ) {
            await db
              .update(LinkTable)
              .set(
                buildMetaTagFields(
                  enableCustomMetaTag,
                  metaTitle,
                  metaDescription,
                  uploadedMetaImage,
                  uploadedMetaFavicon,
                  true,
                ),
              )
              .where(eq(LinkTable.id, newLink.id));
            await revalidateLinks(db, [newLink.id]);
          }
        } catch (error) {
          // The row kept its empty meta fields, so the uploads are garbage.
          await discardUploadedImages(uploaded, finalOrganizationId);
          console.error(
            "Failed to upload metadata images for link:",
            newLink.id,
            error,
          );
          imageUploadError = translate(messages.imageUploadFailed);
        }
      }

      return {
        success: true,
        data: {
          id: newLink.id,
          name: newLink.name,
          key: newLink.key,
        },
        ...(imageUploadError ? { warning: imageUploadError } : {}),
      };
    } catch (error) {
      if (!linkWritten) {
        await discardUploadedImages(uploadedObjectUrls, finalOrganizationId);
      }
      console.error("Error creating/updating link:", error);
      return {
        success: false,
        error: publicErrorMessage(
          error,
          translate(messages.failedCreateOrUpdateLink),
          "link:create",
        ),
      };
    }
  },
);

// Local async wrappers: "use server" files cannot re-export values.
export async function getLink(...args: Parameters<typeof getLinkAction>) {
  return getLinkAction(...args);
}

export async function updateRoomNewFilesPolicy(
  ...args: Parameters<typeof updateRoomNewFilesPolicyAction>
) {
  return updateRoomNewFilesPolicyAction(...args);
}

export async function archiveLink(
  ...args: Parameters<typeof archiveLinkAction>
) {
  return archiveLinkAction(...args);
}

export async function duplicateLink(
  ...args: Parameters<typeof duplicateLinkAction>
) {
  return duplicateLinkAction(...args);
}

export async function generatePreviewToken(
  ...args: Parameters<typeof generatePreviewTokenAction>
) {
  return generatePreviewTokenAction(...args);
}

export async function renameLink(...args: Parameters<typeof renameLinkAction>) {
  return renameLinkAction(...args);
}

export async function toggleLinkActive(
  ...args: Parameters<typeof toggleLinkActiveAction>
) {
  return toggleLinkActiveAction(...args);
}

export async function retargetLinkDocument(
  ...args: Parameters<typeof retargetLinkDocumentAction>
) {
  return retargetLinkDocumentAction(...args);
}

export async function listLinkSections(
  ...args: Parameters<typeof listLinkSectionsAction>
) {
  return listLinkSectionsAction(...args);
}
