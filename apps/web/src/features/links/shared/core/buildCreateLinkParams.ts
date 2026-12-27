import type { LinkValues } from "@/features/links/components/types/CreateLinkSheet.defaults";
import {
  getLinkCreateContext,
  resolveEnableSearch,
} from "@/features/links/shared/core/linkCreateContext.ts";
import {
  DATAROOM_FOLDER_ROOT,
  isDataroomViewerUpload,
  normalizeFolderId,
  requiresVerifiedEmail,
  resolveManageEmail,
} from "@/features/sharing";

type FileRequestTarget = {
  fileRequestNodeId: string | null;
  fileRequestDataRoomId: string | null;
  fileRequestDataRoomNodeId: string | null;
};

interface Options {
  values: LinkValues;
  mode: "create" | "edit" | "duplicate";
  linkId?: string | undefined;
  documentId?: string | undefined;
  dataRoomId?: string | undefined;
  organizationId: string;
  audienceType: "GENERAL" | "GROUP" | "TEAM";
  documentType?: string | null | undefined;
  documentDownloadOnly?: boolean | undefined;
  fileRequestMode?: boolean | undefined;
  fileRequestTarget?: FileRequestTarget | undefined;
  fileRequestFolderUpload?: boolean | undefined;
  managePermissions?: string[] | undefined;
  viewerUpload?: boolean | undefined;
  viewerUploadFolder?: string | undefined;
  boardSectionIds?: string[] | null | undefined;
}

export function buildCreateLinkParams(options: Options) {
  const {
    values,
    mode,
    linkId,
    documentId,
    dataRoomId,
    organizationId,
    audienceType,
    documentType,
    documentDownloadOnly = false,
    fileRequestMode = false,
    fileRequestTarget,
    fileRequestFolderUpload = false,
    managePermissions = [],
    viewerUpload = false,
    viewerUploadFolder = DATAROOM_FOLDER_ROOT,
    boardSectionIds = null,
  } = options;

  const linkContext = getLinkCreateContext({
    documentType,
    documentDownloadOnly,
    isDataroom: Boolean(dataRoomId),
    fileRequestMode,
  });

  const isDataroomUpload = isDataroomViewerUpload({
    fileRequestMode,
    dataRoomId,
    viewerUpload,
  });

  const sectionIds =
    dataRoomId && !fileRequestMode ? (boardSectionIds ?? []) : [];
  const requireVerifiedEmail = requiresVerifiedEmail({
    fileRequestMode,
    dataRoomId,
    viewerUpload,
    boardSectionIds: sectionIds,
  });

  const { viewerManagePermissions, emailProtected, emailAuthenticated } =
    resolveManageEmail(
      fileRequestMode || isDataroomUpload ? managePermissions : [],
      {
        emailProtected: values.emailProtected,
        emailAuthenticated: values.emailAuthenticated,
      },
      {
        requireVerifiedEmail: requireVerifiedEmail || audienceType === "GROUP",
      },
    );

  const agreementRequiresEmail = values.enableAgreement;
  const resolvedEmailProtected = agreementRequiresEmail ? true : emailProtected;

  return {
    linkId: mode === "edit" ? linkId : undefined,
    name: values.name,
    description: values.description,
    documentId: fileRequestMode ? undefined : documentId,
    dataRoomId: fileRequestMode ? undefined : dataRoomId,
    tagIds: values.tagIds,
    emailProtected: resolvedEmailProtected,
    emailAuthenticated,
    allowDownload: dataRoomId
      ? values.allowDownload
      : documentDownloadOnly
        ? true
        : values.allowDownload,
    enableNotification: values.enableNotification,
    enablePassword: values.enablePassword,
    password: values.password,
    enableScreenshotProtection: fileRequestMode
      ? false
      : values.enableScreenshotProtection,
    enableScreenFencing:
      fileRequestMode || linkContext.isWatermarkFencingExempt
        ? false
        : values.enableScreenFencing,
    enableSearch: resolveEnableSearch(values.enableSearch, linkContext),
    expiresAt: values.expiresAt ?? null,
    enableAllowList: values.enableAllowList,
    allowList: values.allowList,
    enableDenyList: values.enableDenyList,
    denyList: values.denyList,
    enableCustomMetaTag: values.enableCustomMetaTag,
    enableEmbed: values.enableEmbed,
    metaTitle: values.metaTitle,
    metaDescription: values.metaDescription,
    metaImage: values.metaImage,
    metaFavicon: values.metaFavicon,
    enableAgreement: values.enableAgreement,
    agreementId: values.agreementId,
    enableIndexFile: values.enableIndexFile ?? false,
    enableWatermark: linkContext.isWatermarkFencingExempt
      ? false
      : values.enableWatermark,
    watermarkConfigId: linkContext.isWatermarkFencingExempt
      ? undefined
      : values.watermarkConfigId || undefined,
    watermarkText: linkContext.isWatermarkFencingExempt
      ? undefined
      : values.watermarkText,
    watermarkImage: linkContext.isWatermarkFencingExempt
      ? undefined
      : values.watermarkImage,
    watermarkIsTiled: linkContext.isWatermarkFencingExempt
      ? undefined
      : values.watermarkIsTiled,
    watermarkPosition: linkContext.isWatermarkFencingExempt
      ? undefined
      : values.watermarkPosition,
    watermarkRotation: linkContext.isWatermarkFencingExempt
      ? undefined
      : values.watermarkRotation,
    watermarkColor: linkContext.isWatermarkFencingExempt
      ? undefined
      : values.watermarkColor,
    watermarkFontSize: linkContext.isWatermarkFencingExempt
      ? undefined
      : values.watermarkFontSize,
    watermarkOpacity: linkContext.isWatermarkFencingExempt
      ? undefined
      : values.watermarkOpacity,
    watermarkFontFamily: linkContext.isWatermarkFencingExempt
      ? undefined
      : values.watermarkFontFamily,
    watermarkApplyOn: linkContext.isWatermarkFencingExempt
      ? undefined
      : values.watermarkApplyOn,
    enableCustomFields:
      linkContext.isMedia || !linkContext.isPageConvertible
        ? false
        : values.enableCustomFields,
    customFields:
      linkContext.isMedia || !linkContext.isPageConvertible
        ? undefined
        : values.customFields,
    organizationId,
    audienceType,
    groupId: values.groupId,
    viewOrientation: values.viewOrientation,
    domainId: values.domainId,
    key: values.key,
    pauseWhenMuted: values.pauseWhenMuted,
    disablePlaybackSpeedChange: values.disablePlaybackSpeedChange,
    disableFastForward: values.disableFastForward,
    brandKitId: values.brandKitId?.trim() ? values.brandKitId.trim() : null,
    ...(fileRequestMode
      ? {
          isFileRequestLink: true as const,
          ...fileRequestTarget,
          viewerFolderUploadEnabled: fileRequestFolderUpload,
          viewerManagePermissions,
        }
      : dataRoomId
        ? {
            viewerUploadEnabled: viewerUpload,
            viewerUploadRoomFolderId: viewerUpload
              ? normalizeFolderId(viewerUploadFolder)
              : null,
            viewerFolderUploadEnabled: viewerUpload
              ? fileRequestFolderUpload
              : false,
            viewerManagePermissions: viewerUpload
              ? viewerManagePermissions
              : [],
            boardSectionIds: sectionIds,
          }
        : {}),
  };
}
