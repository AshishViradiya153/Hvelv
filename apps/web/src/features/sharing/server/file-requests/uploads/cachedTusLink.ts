import "server-only";

import { cache } from "react";

import { db, eq } from "@hvelv/db";

import { andAll, orAll } from "@/lib/db/sqlPredicates";

/** DATAROOM_LINK rows appear even with open-bucket upload off; callers gate task vs open-bucket. */
async function fetchTusLinkUncached(linkId: string) {
  const link = await db.query.Link.findFirst({
    columns: {
      id: true,
      linkType: true,
      viewerUploadEnabled: true,
      viewerFolderUploadEnabled: true,
      viewerManagePermissions: true,
      enableNotification: true,
      organizationId: true,
      isActive: true,
      isArchived: true,
      emailProtected: true,
      emailAuthenticated: true,
      password: true,
      enableAgreement: true,
      agreementDocumentId: true,
      enableAllowList: true,
      enableDenyList: true,
      fileRequestNodeId: true,
      fileRequestDataRoomNodeId: true,
      dataRoomId: true,
      documentId: true,
      domainId: true,
      audienceType: true,
      groupId: true,
      allowList: true,
      denyList: true,
      expiresAt: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, linkId),
          orAll(
            eq(t.linkType, "FILE_REQUEST_LINK"),
            eq(t.linkType, "DATAROOM_LINK"),
          ),
        ),
    },
    with: {
      Organization: {
        columns: { metadata: true },
      },
      Domain: {
        columns: { archived: true, verified: true },
      },
      dataRoom: {
        columns: { isArchived: true },
      },
      ViewerGroup: {
        columns: { allowForEveryone: true },
      },
      document_agreementDocumentId: {
        columns: { id: true },
        with: {
          DocumentVersions: {
            columns: { id: true },
            where: { isPrimary: true },
            limit: 1,
          },
        },
      },
    },
  });

  if (!link) return null;

  return {
    ...link,
    organization: link.Organization,
    domain: link.Domain,
    dataRoom: link.dataRoom,
    groupAllowForEveryone: link.ViewerGroup?.allowForEveryone ?? null,
    agreementDocumentVersionId:
      link.document_agreementDocumentId?.DocumentVersions[0]?.id ?? null,
  };
}

export type TusLink = NonNullable<
  Awaited<ReturnType<typeof fetchTusLinkUncached>>
>;

export const cachedTusLink = cache(fetchTusLinkUncached);
