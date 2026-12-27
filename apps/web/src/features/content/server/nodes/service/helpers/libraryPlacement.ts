import "server-only";

import { eq, inArray, sql, type DbOrTx, type SQL } from "@hvelv/db";
import { document, node } from "@hvelv/db/schema";

import type { FolderDbStatus } from "@/lib/constants";
import { andAll } from "@/lib/db/sqlPredicates";

export type LibraryDocumentIdCol =
  typeof document.id | typeof node.documentId | SQL;

export function existsLibraryPlacement(
  documentIdCol: LibraryDocumentIdCol = document.id,
  status: FolderDbStatus = "active",
  organizationId?: string,
): SQL {
  return sql`exists (
    select 1 from node ln
    where ln."documentId" = ${documentIdCol}
      and ln."spaceType" = 'LIBRARY'
      and ln."nodeType" = 'DOCUMENT'
      and ln."status" = ${status}
      ${organizationId ? sql`and ln."organizationId" = ${organizationId}::uuid` : sql``}
  )`;
}

/** List-row alias of `existsLibraryPlacement`. */
export function libraryVisibleExpr(
  documentIdCol: LibraryDocumentIdCol = document.id,
  status: FolderDbStatus = "active",
  organizationId?: string,
) {
  return sql<boolean>`exists (
    select 1 from node ln
    where ln."documentId" = ${documentIdCol}
      and ln."spaceType" = 'LIBRARY'
      and ln."nodeType" = 'DOCUMENT'
      and ln."status" = ${status}
      ${organizationId ? sql`and ln."organizationId" = ${organizationId}::uuid` : sql``}
  )`.as("libraryVisible");
}

export async function hasLibraryPlacement(
  dbOrTx: DbOrTx,
  documentId: string,
  opts?: { organizationId?: string | undefined },
): Promise<boolean> {
  const row = await dbOrTx.query.node.findFirst({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.documentId, documentId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
          ...(opts?.organizationId
            ? [eq(t.organizationId, opts.organizationId)]
            : []),
        ),
    },
  });
  return Boolean(row);
}

/** True when every active placement of the document is PERSONAL. */
export async function isPersonalOnlyDocument(
  dbOrTx: DbOrTx,
  organizationId: string | null,
  documentId: string,
): Promise<boolean> {
  const rows = await dbOrTx.query.node.findMany({
    columns: { spaceType: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.documentId, documentId),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
          ...(organizationId ? [eq(t.organizationId, organizationId)] : []),
        ),
    },
  });
  return rows.length > 0 && rows.every((row) => row.spaceType === "PERSONAL");
}

export async function libraryPlacedDocIds(
  dbOrTx: DbOrTx,
  documentIds: string[],
  opts?: { organizationId?: string | undefined },
): Promise<Set<string>> {
  const unique = [...new Set(documentIds.filter(Boolean))];
  if (unique.length === 0) return new Set();

  const rows = await dbOrTx.query.node.findMany({
    columns: { documentId: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.documentId, unique),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
          ...(opts?.organizationId
            ? [eq(t.organizationId, opts.organizationId)]
            : []),
        ),
    },
  });

  return new Set(
    rows.map((r) => r.documentId).filter((id): id is string => Boolean(id)),
  );
}
