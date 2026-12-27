import "server-only";

import type { DocumentStorageType } from "@hvelv/db";
import type { ContentStatus } from "@hvelv/db/enums";

import { resolveDownloadVersion } from "@/features/documents/server/delivery/resolveDownloadVersion";
import { ApiError } from "@/lib/api/errors";

export type OrgDocVersion = {
  document: {
    id: string;
    name: string;
    organizationId: string;
    status: ContentStatus;
    deletedAt: Date | null;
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
    fileSize: number;
    bucket: string | null;
    region: string | null;
    provider: string | null;
    endpoint: string | null;
    credentialId: string | null;
    keyPrefix: string | null;
    forcePathStyle: boolean | null;
  };
};

export function requireDocId(documentId: string): string {
  const normalized = documentId.trim();
  if (!normalized) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid document ID",
    });
  }

  return normalized;
}

export async function getOrgDocVersion(params: {
  documentId: string;
  organizationId: string;
  /** Set when the caller already loaded and access-checked the document. */
  document?: { id: string; name: string } | undefined;
  /** Preview-only: resolve trashed documents (caller authorized via trashed ACL). */
  allowTrashed?: boolean | undefined;
}): Promise<OrgDocVersion> {
  const documentId = requireDocId(params.documentId);

  // A pre-loaded document must be the one asked for; the row is re-read
  // either way, so the org, status and primary version are always current.
  if (params.document && params.document.id !== documentId) {
    throw new ApiError({
      code: "not_found",
      message: "Document not found",
    });
  }

  const { document: resolvedDocument, version } = await resolveDownloadVersion({
    documentId,
    organizationId: params.organizationId,
    allowTrashed: params.allowTrashed,
  });

  return {
    document: {
      id: resolvedDocument.id,
      name: resolvedDocument.name,
      organizationId: resolvedDocument.organizationId,
      status: resolvedDocument.status,
      deletedAt: resolvedDocument.deletedAt,
    },
    version,
  };
}

export type ViewDoc = Omit<OrgDocVersion, "version"> & {
  downloadOnly: boolean;
  document: OrgDocVersion["document"] & {
    sourceLinkId: string | null;
    uploadedByViewerId: string | null;
    isAgreement: boolean;
    isArchived: boolean;
  };
  version: OrgDocVersion["version"] & {
    hasPages: boolean;
    pageCount: number | null;
  };
};

export async function getViewDoc(params: {
  documentId: string;
  organizationId: string;
}): Promise<ViewDoc> {
  const documentId = requireDocId(params.documentId);

  const { document: resolvedDocument, version } = await resolveDownloadVersion({
    documentId,
    organizationId: params.organizationId,
  });
  if (
    resolvedDocument.isArchived ||
    resolvedDocument.status !== "active" ||
    resolvedDocument.deletedAt !== null
  ) {
    throw new ApiError({ code: "not_found", message: "Document not found" });
  }

  return {
    document: {
      id: resolvedDocument.id,
      name: resolvedDocument.name,
      organizationId: resolvedDocument.organizationId,
      status: resolvedDocument.status,
      deletedAt: resolvedDocument.deletedAt,
      sourceLinkId: resolvedDocument.sourceLinkId,
      uploadedByViewerId: resolvedDocument.uploadedByViewerId,
      isAgreement: resolvedDocument.isAgreement,
      isArchived: resolvedDocument.isArchived,
    },
    version,
    downloadOnly: resolvedDocument.downloadOnly ?? false,
  };
}

export function requirePreviewFile(
  version: Pick<OrgDocVersion["version"], "originalFilePath">,
): void {
  if (!version.originalFilePath?.trim()) {
    throw new ApiError({
      code: "not_found",
      message: "File not found",
    });
  }
}
