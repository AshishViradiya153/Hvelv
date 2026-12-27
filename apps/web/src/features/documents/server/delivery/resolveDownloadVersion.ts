import "server-only";

import { db, type DocumentStorageType } from "@hvelv/db";
import type { ContentStatus } from "@hvelv/db/enums";

import { ApiError } from "@/lib/api/errors";
import type { JsonObject } from "@/lib/types/jsonValue";

/** Single resolver for download versions: primary uses the active version, history passes an explicit id. */
const VERSION_COLUMNS = {
  id: true,
  versionNumber: true,
  originalFileName: true,
  originalFilePath: true,
  transcodedFilePath: true,
  convertedPdfPath: true,
  type: true,
  contentType: true,
  storageType: true,
  pageCount: true,
  fileSize: true,
  hasPages: true,
  processingStatus: true,
  processingError: true,
  bucket: true,
  region: true,
  provider: true,
  endpoint: true,
  credentialId: true,
  keyPrefix: true,
  forcePathStyle: true,
} as const;

export interface ResolvedDownloadVersion {
  document: {
    id: string;
    name: string;
    organizationId: string;
    downloadOnly: boolean | null;
    sourceLinkId: string | null;
    uploadedByViewerId: string | null;
    isAgreement: boolean;
    isArchived: boolean;
    status: ContentStatus;
    deletedAt: Date | null;
    organization: { metadata: string | JsonObject | null } | null;
  };
  version: {
    id: string;
    versionNumber: number;
    originalFileName: string | null;
    originalFilePath: string | null;
    transcodedFilePath: string | null;
    convertedPdfPath: string | null;
    type: string | null;
    contentType: string | null;
    storageType: DocumentStorageType;
    pageCount: number | null;
    fileSize: number;
    hasPages: boolean;
    bucket: string | null;
    region: string | null;
    provider: string | null;
    endpoint: string | null;
    credentialId: string | null;
    keyPrefix: string | null;
    forcePathStyle: boolean | null;
  };
}

export async function resolveDownloadVersion(params: {
  documentId: string;
  organizationId: string;
  /** Omit for the current primary version; supply for a history download. */
  versionId?: string | null;
  /** Preview-only: also resolve trashed docs (caller authorized via trashed ACL). */
  allowTrashed?: boolean | undefined;
}): Promise<ResolvedDownloadVersion> {
  const documentId = params.documentId.trim();
  if (!documentId) {
    throw new ApiError({ code: "bad_request", message: "Invalid document ID" });
  }

  const versionsQuery = params.versionId
    ? {
        where: { id: params.versionId.trim() },
        limit: 1,
      }
    : {
        where: { isPrimary: true },
        orderBy: { versionNumber: "desc" as const },
        limit: 1,
      };

  const doc = await db.query.document.findFirst({
    columns: {
      id: true,
      name: true,
      organizationId: true,
      downloadOnly: true,
      sourceLinkId: true,
      uploadedByViewerId: true,
      isAgreement: true,
      isArchived: true,
      status: true,
      deletedAt: true,
    },
    where: {
      id: documentId,
      organizationId: params.organizationId,
    },
    with: {
      Organization: { columns: { metadata: true } },
      DocumentVersions: { columns: VERSION_COLUMNS, ...versionsQuery },
    },
  });

  if (!doc) {
    throw new ApiError({ code: "not_found", message: "Document not found" });
  }
  if (doc.isArchived) {
    throw new ApiError({ code: "not_found", message: "Document not found" });
  }
  // Org equality above is the tenancy boundary; status is enforced here so
  // the default path stays exactly active-only while the preview-only
  // trashed branch can admit trashed rows the caller already authorized.
  if (
    !params.allowTrashed &&
    (doc.status !== "active" || doc.deletedAt != null)
  ) {
    throw new ApiError({ code: "not_found", message: "Document not found" });
  }
  const version = doc.DocumentVersions[0];
  if (!version) {
    throw new ApiError({
      code: "not_found",
      message: "Document version not found",
    });
  }

  return {
    document: {
      id: doc.id,
      name: doc.name,
      organizationId: doc.organizationId,
      downloadOnly: doc.downloadOnly,
      sourceLinkId: doc.sourceLinkId ?? null,
      uploadedByViewerId: doc.uploadedByViewerId ?? null,
      isAgreement: doc.isAgreement,
      isArchived: doc.isArchived,
      status: doc.status,
      deletedAt: doc.deletedAt,
      organization: {
        metadata: doc.Organization.metadata as string | JsonObject | null,
      },
    },
    version,
  };
}
