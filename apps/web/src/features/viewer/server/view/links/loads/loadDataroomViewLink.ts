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

export async function loadDataroomViewLink(linkId: string) {
  const linkRow = await db.query.Link.findFirst({
    columns: VIEW_LINK_BASE_COLUMNS,
    where: { id: linkId },
    with: {
      dataRoom: VIEW_LINK_DATAROOM_WITH,
      Domain: VIEW_LINK_DOMAIN_WITH,
      document_agreementDocumentId: VIEW_LINK_AGREEMENT_WITH,
      Organization: VIEW_LINK_ORGANIZATION_WITH,
      CustomFields: {
        columns: {
          identifier: true,
          label: true,
          required: true,
        },
        ...VIEW_LINK_CUSTOM_FIELDS_ORDER,
      },
      ViewerGroup: VIEW_LINK_GROUP_WITH,
      document_documentId: {
        columns: { isAgreement: true },
        with: {
          DocumentVersions: {
            columns: { id: true },
            where: { isPrimary: true },
            orderBy: { versionNumber: "desc" },
            limit: 1,
          },
        },
      },
    },
  });

  if (!linkRow) return null;

  return {
    ...linkRow,
    groupAllowForEveryone: linkRow.ViewerGroup?.allowForEveryone ?? null,
    domain: linkRow.Domain,
    agreementDocument: linkRow.document_agreementDocumentId ?? null,
    agreementDocumentVersionId: agreementVersionIdOf(linkRow),
    organization: linkRow.Organization,
    customFields: linkRow.CustomFields,
  };
}

export type DataroomViewLink = NonNullable<
  Awaited<ReturnType<typeof loadDataroomViewLink>>
>;
