import "server-only";

import { db, eq, sql } from "@hvelv/db";
import type { PageProcessingStatus } from "@hvelv/db/enums";
import { document } from "@hvelv/db/schema";

import { andAll } from "@/lib/db/sqlPredicates";

import { VIEW_DOC_VERSION_COLUMNS } from "./constants";

export type PreloadedDocVersion = {
  id: string;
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
  processingStatus: PageProcessingStatus;
  versionNumber: number;
  document: {
    organizationId: string;
    downloadOnly: boolean | null;
    type: string | null;
    fileSize: number | null;
    name: string | null;
    viewOrientation: "HORIZONTAL" | "VERTICAL";
    sourceLinkId: string | null;
    uploadedByViewerId: string | null;
  };
};

export async function loadLatestDocVersion(
  documentId: string | null | undefined,
  organizationId?: string | null,
): Promise<{
  docVersionId: string | null;
  versionNumber: number;
  docVersion: PreloadedDocVersion | null;
}> {
  if (!documentId) {
    return {
      docVersionId: null,
      versionNumber: 1,
      docVersion: null,
    };
  }

  const docVersionRow = await db.query.DocumentVersion.findFirst({
    columns: VIEW_DOC_VERSION_COLUMNS,
    // The document id comes from the request: scope to the org's document.
    where: {
      RAW: (t) =>
        organizationId
          ? andAll(
              eq(t.documentId, documentId),
              sql`exists (
                select 1 from ${document}
                where ${document.id} = ${t.documentId}
                  and ${document.organizationId} = ${organizationId}
                  and ${document.status} = 'active'
              )`,
            )
          : eq(t.documentId, documentId),
    },
    // The version assets serve (the primary one), so page data and bytes
    // always agree; the newest version only as a fallback.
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
          sourceLinkId: true,
          uploadedByViewerId: true,
        },
      },
    },
  });

  const docVersion = docVersionRow
    ? {
        ...docVersionRow,
        document: docVersionRow.document,
      }
    : null;

  return {
    docVersionId: docVersion?.id ?? null,
    versionNumber: docVersion?.versionNumber ?? 1,
    docVersion,
  };
}
