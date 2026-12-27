import "server-only";

import { db } from "@hvelv/db";

import {
  agreementVersionIdOf,
  VIEW_LINK_AGREEMENT_WITH,
  VIEW_LINK_BASE_COLUMNS,
  VIEW_LINK_CUSTOM_FIELDS_ORDER,
  VIEW_LINK_DATAROOM_WITH,
  VIEW_LINK_DOMAIN_WITH,
  VIEW_LINK_GROUP_WITH,
  VIEW_LINK_ORGANIZATION_WITH,
} from "./viewLinkShared";

export async function loadDocumentViewLink(linkId: string) {
  const linkRow = await db.query.Link.findFirst({
    columns: {
      ...VIEW_LINK_BASE_COLUMNS,
      allowDownload: true,
      enableScreenshotProtection: true,
      enableScreenFencing: true,
      enableSearch: true,
      pauseWhenMuted: true,
      disablePlaybackSpeedChange: true,
      disableFastForward: true,
    },
    where: { id: linkId },
    with: {
      dataRoom: VIEW_LINK_DATAROOM_WITH,
      document_agreementDocumentId: VIEW_LINK_AGREEMENT_WITH,
      Organization: VIEW_LINK_ORGANIZATION_WITH,
      CustomFields: {
        columns: {
          type: true,
          identifier: true,
          label: true,
          placeholder: true,
          required: true,
          options: true,
        },
        ...VIEW_LINK_CUSTOM_FIELDS_ORDER,
      },
      document_documentId: {
        columns: {
          downloadOnly: true,
          type: true,
          fileSize: true,
          isAgreement: true,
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
      Domain: VIEW_LINK_DOMAIN_WITH,
      ViewerGroup: VIEW_LINK_GROUP_WITH,
    },
  });

  if (!linkRow) return null;

  return {
    ...linkRow,
    groupAllowForEveryone: linkRow.ViewerGroup?.allowForEveryone ?? null,
    domain: linkRow.Domain,
    organization: linkRow.Organization,
    agreementDocument: linkRow.document_agreementDocumentId ?? null,
    agreementDocumentVersionId: agreementVersionIdOf(linkRow),
    customFields: linkRow.CustomFields,
    document: linkRow.document_documentId
      ? {
          ...linkRow.document_documentId,
          versions: linkRow.document_documentId.DocumentVersions,
        }
      : null,
  };
}

export type DocumentViewLink = NonNullable<
  Awaited<ReturnType<typeof loadDocumentViewLink>>
>;
