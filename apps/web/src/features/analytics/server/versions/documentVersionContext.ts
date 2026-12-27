import "server-only";

import type { DB } from "@hvelv/db";

import {
  completionCount,
  getDocumentTypeFlags,
  type DocumentTypeFlags,
} from "@/features/analytics/shared/utils/analytics.ts";

/** One source of truth for version metadata so core metrics and engagement cannot drift. */
export type DocumentVersionContext = {
  document: {
    id: string;
    pageCount: number | null;
    type: string | null;
    contentType: string | null;
  };
  versions: {
    versionNumber: number;
    pageCount: number | null;
    length: number | null;
    sheetsName: string[] | null;
  }[];
  flags: DocumentTypeFlags;
  versionCountMap: Map<number, number>;
  versionLengthMap: Map<number, number | null>;
  fallbackCount: number;
};

export async function loadDocumentVersionContext(
  client: DB,
  input: {
    organizationId: string;
    documentId: string;
    versionNumbers: number[];
  },
): Promise<DocumentVersionContext | null> {
  const { organizationId, documentId, versionNumbers } = input;
  if (versionNumbers.length === 0) return null;

  const document = await client.query.document.findFirst({
    columns: { id: true, pageCount: true, type: true, contentType: true },
    where: { id: documentId, organizationId, status: "active" },
  });
  if (!document) return null;

  const flags = getDocumentTypeFlags(document.type, document.contentType);
  const unique = [...new Set(versionNumbers)];
  const versions = await client.query.DocumentVersion.findMany({
    columns: {
      versionNumber: true,
      pageCount: true,
      length: true,
      sheetsName: true,
    },
    where: { documentId, versionNumber: { in: unique } },
  });
  if (versions.length !== unique.length) return null;

  return {
    document,
    versions,
    flags,
    versionCountMap: new Map(
      versions.map((version) => [
        version.versionNumber,
        completionCount(
          flags,
          version.sheetsName,
          version.pageCount,
          document.pageCount,
        ),
      ]),
    ),
    versionLengthMap: new Map(
      versions.map((version) => [version.versionNumber, version.length]),
    ),
    fallbackCount: completionCount(flags, null, null, document.pageCount),
  };
}
