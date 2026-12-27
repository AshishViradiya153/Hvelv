import "server-only";

import { cache } from "react";

import { db } from "@hvelv/db";

import { VIEW_DOC_VERSION_COLUMNS } from "@/features/viewer/server/view/links/loads/constants";
import {
  isDocumentLinkType,
  linkHasViewerGate,
} from "@/features/viewer/shared/view/links/access/linkAccess.ts";

async function loadOpenDocSource(linkId: string, expectedDocumentId: string) {
  const [linkRow, docVersionRow] = await Promise.all([
    db.query.Link.findFirst({
      columns: {
        id: true,
        name: true,
        linkType: true,
        documentId: true,
        dataRoomId: true,
        organizationId: true,
        enableNotification: true,
        isActive: true,
        isArchived: true,
        expiresAt: true,
        emailProtected: true,
        emailAuthenticated: true,
        password: true,
        allowList: true,
        denyList: true,
        enableAllowList: true,
        enableDenyList: true,
        audienceType: true,
        groupId: true,
        enableAgreement: true,
        agreementDocumentId: true,
        enableWatermark: true,
        pauseWhenMuted: true,
        disablePlaybackSpeedChange: true,
        disableFastForward: true,
        allowDownload: true,
        enableSearch: true,
        enableScreenshotProtection: true,
        enableScreenFencing: true,
        domainId: true,
      },
      where: { id: linkId },
      with: {
        CustomFields: {
          columns: {
            type: true,
            identifier: true,
            label: true,
            placeholder: true,
            required: true,
            options: true,
          },
          where: { disabled: false },
          orderBy: { orderIndex: "asc" },
        },
        Organization: {
          columns: { metadata: true, slug: true, name: true },
        },
        document_documentId: {
          columns: {
            downloadOnly: true,
            type: true,
            fileSize: true,
            isAgreement: true,
            status: true,
            deletedAt: true,
            isArchived: true,
          },
          with: {
            DocumentVersions: {
              columns: { id: true, contentType: true },
              where: { isPrimary: true },
              orderBy: { versionNumber: "desc" },
              limit: 1,
            },
          },
        },
        document_agreementDocumentId: {
          columns: { id: true },
          with: {
            DocumentVersions: {
              columns: { id: true },
              where: { isPrimary: true },
              orderBy: { versionNumber: "desc" },
              limit: 1,
            },
          },
        },
        ViewerGroup: {
          columns: {
            allowForEveryone: true,
          },
        },
        Domain: {
          columns: { archived: true, verified: true },
        },
      },
    }),
    db.query.DocumentVersion.findFirst({
      columns: VIEW_DOC_VERSION_COLUMNS,
      where: { documentId: expectedDocumentId },
      orderBy: { isPrimary: "desc", versionNumber: "desc" },
      with: {
        document: {
          columns: {
            organizationId: true,
            downloadOnly: true,
            type: true,
            fileSize: true,
            name: true,
            viewOrientation: true,
            isAgreement: true,
          },
        },
      },
    }),
  ]);

  if (!linkRow?.organizationId) return null;
  if (linkHasViewerGate(linkRow)) return null;
  // GROUP links are gated even with no other gate configured: SSR minting
  // would otherwise create anonymous counted views for closed groups.
  if (
    linkRow.audienceType === "GROUP" &&
    linkRow.groupId &&
    linkRow.ViewerGroup?.allowForEveryone !== true
  ) {
    return null;
  }
  if (!isDocumentLinkType(linkRow.linkType)) return null;
  if (linkRow.dataRoomId) return null;
  if (!linkRow.isActive || linkRow.isArchived) return null;
  if (linkRow.expiresAt && linkRow.expiresAt < new Date()) return null;
  // Same domain gate as guardViewerLink: lapsed verification revokes SSR minting.
  if (
    linkRow.domainId &&
    (!linkRow.Domain || linkRow.Domain.archived || !linkRow.Domain.verified)
  )
    return null;

  const documentId = linkRow.documentId;
  if (!documentId || documentId !== expectedDocumentId) return null;
  // Mirror validateLinkStatus's document-availability rule: an archived,
  // trashed, or deleted document must never SSR-mint a view.
  const doc = linkRow.document_documentId;
  if (
    doc &&
    (doc.status !== "active" || doc.deletedAt != null || doc.isArchived)
  ) {
    return null;
  }
  if (!docVersionRow) return null;

  const organizationId = linkRow.organizationId;
  return {
    linkRow: {
      ...linkRow,
      organizationId,
      groupAllowForEveryone: linkRow.ViewerGroup?.allowForEveryone ?? null,
      agreementDocumentVersionId:
        linkRow.document_agreementDocumentId?.DocumentVersions[0]?.id ?? null,
    },
    docVersionRow,
    documentId,
    organizationId,
    docVersion: { ...docVersionRow, document: docVersionRow.document },
    document: linkRow.document_documentId
      ? {
          ...linkRow.document_documentId,
          versions: linkRow.document_documentId.DocumentVersions,
        }
      : null,
  };
}

export type OpenDocSsrSource = NonNullable<
  Awaited<ReturnType<typeof loadOpenDocSource>>
>;

export const loadOpenDocSsrSource = cache(loadOpenDocSource);
