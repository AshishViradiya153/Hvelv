import "server-only";

import { db } from "@hvelv/db";
import type { PageProcessingStatus } from "@hvelv/db/enums";

import { viewInlineKind } from "@/features/documents";
import type { ViewProcessingStatus } from "@/features/viewer/components/app/shared/viewTypes";
import {
  buildViewAssetUrl,
  buildViewMediaStreamUrl,
  buildViewPageUrl,
  buildViewPreviewUrl,
} from "@/features/viewer/shared/view/links/loads/buildViewAssetUrl.ts";
import {
  isEffectiveDownloadOnly,
  isExternalDocumentType,
  isPageConvertibleType,
} from "@/lib/constants/fileTypes";

/** Latest document version row needed to render a document in the viewer. */
export interface ViewDocVersion {
  type: string | null;
  contentType: string | null;
  storageType: string;
  originalFilePath: string | null;
  originalFileName: string | null;
  transcodedFilePath: string | null;
  convertedPdfPath: string | null;
  externalUri: string | null;
  hasPages: boolean;
  pageCount: number | null;
  fileSize?: number | null | undefined;
  processingStatus: PageProcessingStatus;
  versionNumber: number;
  /** Creation-time storage target stamp; absent on unstamped rows. */
  bucket?: string | null | undefined;
  region?: string | null | undefined;
  provider?: string | null | undefined;
  endpoint?: string | null | undefined;
  credentialId?: string | null | undefined;
  keyPrefix?: string | null | undefined;
  forcePathStyle?: boolean | null | undefined;
  document: {
    organizationId: string;
    downloadOnly: boolean | null;
    type: string | null;
    fileSize: number | null;
    name: string | null;
    viewOrientation: "HORIZONTAL" | "VERTICAL";
  };
}

function viewProcessingStatus(
  status: PageProcessingStatus | null | undefined,
): ViewProcessingStatus | undefined {
  return status === "PENDING" || status === "PROCESSING" || status === "FAILED"
    ? status
    : undefined;
}

interface ViewPayloadLink {
  documentId: string | null;
  name: string | null;
  enableWatermark: boolean | null;
  pauseWhenMuted: boolean | null;
  disablePlaybackSpeedChange: boolean | null;
  disableFastForward: boolean | null;
  customFields?:
    | Array<{
        type: string;
        identifier: string;
        label: string;
        placeholder: string | null;
        required: boolean | null;
        options: string[] | null;
      }>
    | null
    | undefined;
}

interface ViewPayloadOptions {
  link: ViewPayloadLink;
  linkId: string;
  documentId?: string | null | undefined;
  docVersion: ViewDocVersion | null;
  documentVersionId: string | null;
  baseUrl: string;
  email?: string | null | undefined;
  viewAssetToken?: string | null | undefined;
  isPreview: boolean;
  previewToken?: string | null | undefined;
  viewId?: string | null | undefined;
  viewerId?: string | null | undefined;
  hasVerificationToken: boolean;
  isDataroomDocument: boolean;
  canDownloadDocument: boolean;
  enableQA: boolean;
  isTeamMember: boolean;
  allowDownload: boolean;
  enableSearch?: boolean | undefined;
  enableScreenshotProtection?: boolean | undefined;
  enableScreenFencing?: boolean | undefined;
}

type PageRecord = {
  url: string;
  pageNumber: number;
  file: string;
  pageLinks: Array<{ href: string; coords: string }>;
  metadata: Record<string, number | undefined>;
};

type ResolvedDocumentVersion = ViewDocVersion & {
  file?: string | null | undefined;
};

async function resolveDocumentContent(params: {
  docVersion: ViewDocVersion;
  documentVersionId: string | null;
  link: ViewPayloadLink;
  linkId: string;
  documentId?: string | null | undefined;
  baseUrl: string;
  isDownloadOnly: boolean;
}): Promise<{
  pages?: PageRecord[] | undefined;
  totalPageCount?: number | undefined;
  documentVersion?: ResolvedDocumentVersion | undefined;
  processingStatus?: ViewProcessingStatus | undefined;
}> {
  const {
    docVersion,
    documentVersionId,
    link,
    linkId,
    documentId,
    baseUrl,
    isDownloadOnly,
  } = params;

  const isPageConvertible =
    !isDownloadOnly &&
    docVersion.contentType != null &&
    docVersion.contentType !== "" &&
    isPageConvertibleType(docVersion.contentType);

  if (isPageConvertible && docVersion.hasPages && documentVersionId) {
    const pages = await db.query.page.findMany({
      columns: {
        pageNumber: true,
        pageLinks: true,
        metadata: true,
      },
      where: { documentVersionId },
      orderBy: { pageNumber: "asc" },
    });

    if (pages.length === 0) {
      return {
        processingStatus: viewProcessingStatus(docVersion.processingStatus),
      };
    }

    return {
      totalPageCount: docVersion.pageCount ?? pages.length,
      pages: pages.map((page) => {
        const pageUrl = buildViewPageUrl({
          baseUrl,
          linkId,
          pageNumber: page.pageNumber,
          documentId: documentId || link.documentId,
        });

        return {
          url: pageUrl,
          pageNumber: page.pageNumber,
          file: pageUrl,
          pageLinks:
            (page.pageLinks as Array<{
              href: string;
              coords: string;
            }> | null) || [],
          metadata:
            (page.metadata as Record<string, number | undefined> | null) || {},
        };
      }),
    };
  }

  if (isPageConvertible && docVersion.type !== "pdf") {
    return {
      processingStatus: viewProcessingStatus(docVersion.processingStatus),
    };
  }

  let documentVersion: ResolvedDocumentVersion = docVersion;

  if (
    documentVersion.type === "pdf" ||
    documentVersion.type === "image" ||
    documentVersion.type === "video" ||
    documentVersion.type === "audio" ||
    documentVersion.type === "cad"
  ) {
    const filePathToUse =
      (documentVersion.type === "video" || documentVersion.type === "audio") &&
      documentVersion.transcodedFilePath
        ? documentVersion.transcodedFilePath
        : documentVersion.originalFilePath;

    let fileUrl: string | null = null;
    if (documentVersion.type === "image" && filePathToUse) {
      fileUrl = buildViewAssetUrl({
        baseUrl,
        pathname: `/api/view/${linkId}/image`,
        documentId: documentId || link.documentId,
      });
    } else if (documentVersion.type === "pdf" && filePathToUse) {
      fileUrl = buildViewPreviewUrl({
        baseUrl,
        linkId,
        documentId: documentId || link.documentId,
      });
    } else if (filePathToUse) {
      fileUrl = buildViewMediaStreamUrl({
        baseUrl,
        linkId,
        documentId: documentId || link.documentId,
      });
    }

    documentVersion = { ...documentVersion, file: fileUrl };
  }

  const inlinePreviewKind =
    documentVersion.originalFilePath &&
    viewInlineKind({
      type: documentVersion.type,
      contentType: docVersion.contentType,
      name: docVersion.document.name ?? docVersion.originalFileName ?? null,
    });

  if (inlinePreviewKind) {
    documentVersion = {
      ...documentVersion,
      file: buildViewPreviewUrl({
        baseUrl,
        linkId,
        documentId: documentId || link.documentId,
      }),
    };
  }

  return { documentVersion };
}

const FILE_BEARING_TYPES = new Set([
  "pdf",
  "image",
  "zip",
  "video",
  "audio",
  "cad",
  "sheet",
]);

export async function buildViewPayload(params: ViewPayloadOptions) {
  const {
    link,
    linkId,
    documentId,
    docVersion,
    documentVersionId,
    baseUrl,
    email,
    viewAssetToken,
    isPreview,
    viewId,
    viewerId,
    hasVerificationToken,
    isDataroomDocument,
    canDownloadDocument,
    enableQA,
    isTeamMember,
    allowDownload,
    enableSearch,
    enableScreenshotProtection,
    enableScreenFencing,
  } = params;

  const isDownloadOnly = docVersion
    ? isEffectiveDownloadOnly({
        downloadOnly: docVersion.document.downloadOnly,
        type: docVersion.document.type,
        contentType: docVersion.contentType,
        fileSize: docVersion.document.fileSize,
      })
    : false;
  const documentSummary = docVersion
    ? {
        downloadOnly: isDownloadOnly,
        name: docVersion.document.name,
        viewOrientation: docVersion.document.viewOrientation,
      }
    : null;

  const content = docVersion
    ? await resolveDocumentContent({
        docVersion,
        documentVersionId,
        link,
        linkId,
        documentId,
        baseUrl,
        isDownloadOnly,
      })
    : {};

  const {
    pages: documentPages,
    totalPageCount,
    documentVersion,
    processingStatus,
  } = content;

  // Omit `file` when unset (don't send null).
  const file =
    documentVersion &&
    FILE_BEARING_TYPES.has(documentVersion.type ?? "") &&
    "file" in documentVersion
      ? documentVersion.file
      : undefined;

  return {
    message: "View recorded",
    viewId: !isPreview && viewId ? viewId : undefined,
    isPreview: isPreview ? true : undefined,
    viewAssetToken: viewAssetToken ?? undefined,
    contentType: docVersion?.contentType ?? undefined,
    file,
    pages: documentPages ?? undefined,
    totalPages:
      documentPages && totalPageCount !== undefined
        ? totalPageCount
        : undefined,
    fileType: documentVersion
      ? documentVersion.type
      : documentPages
        ? "pdf"
        : undefined,
    processingStatus,
    viewerEmail: email || undefined,
    linkName: link.name || undefined,
    searchablePdf: docVersion
      ? (docVersion.type === "pdf" &&
          docVersion.storageType === "S3_PATH" &&
          Boolean(docVersion.originalFilePath)) ||
        Boolean(docVersion.convertedPdfPath)
      : undefined,
    verificationToken: hasVerificationToken ? true : undefined,
    downloadOnly: documentSummary?.downloadOnly ?? false,
    documentName: documentSummary?.name ?? undefined,
    viewOrientation: documentSummary?.viewOrientation ?? undefined,
    viewerId: !isPreview && viewerId ? viewerId : undefined,
    versionNumber: docVersion?.versionNumber ?? undefined,
    documentVersionId: documentVersionId ?? undefined,
    externalUri:
      (isExternalDocumentType(docVersion?.type) && docVersion?.externalUri) ||
      undefined,
    pauseWhenMuted: link.pauseWhenMuted ?? false,
    disablePlaybackSpeedChange: link.disablePlaybackSpeedChange ?? false,
    disableFastForward: link.disableFastForward ?? false,
    customFields:
      link.customFields && link.customFields.length > 0
        ? link.customFields.map((field) => ({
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
        : undefined,
    allowDownload,
    ...(enableSearch !== undefined ? { enableSearch } : {}),
    ...(enableScreenshotProtection !== undefined
      ? { enableScreenshotProtection }
      : {}),
    ...(enableScreenFencing !== undefined ? { enableScreenFencing } : {}),
    ...(isDataroomDocument && {
      canDownload: canDownloadDocument,
      enableQA,
    }),
    ...(isTeamMember && { isTeamMember: true }),
  };
}

export type ViewPayload = Awaited<ReturnType<typeof buildViewPayload>>;
