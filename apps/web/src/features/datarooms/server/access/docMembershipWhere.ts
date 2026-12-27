import "server-only";

import { db, eq, exists, inArray, sql, type SQL } from "@hvelv/db";
import { document, node } from "@hvelv/db/schema";

import { andAll } from "@/lib/db/sqlPredicates";

type DocumentTable = typeof document;

export function roomDocumentWhere(
  documentIds: string[],
  organizationId: string,
  dataRoomId: string,
  t: DocumentTable,
): SQL {
  const ids = [...new Set(documentIds)];
  if (ids.length === 0) {
    // Every caller guards non-empty ids; an empty list here is a programming
    // error, and silently matching nothing (or everything) would hide it.
    throw new Error("roomDocumentWhere requires at least one id");
  }

  // Room membership is via active DOCUMENT nodes.
  return andAll(
    inArray(t.id, ids),
    eq(t.organizationId, organizationId),
    eq(t.status, "active"),
    exists(
      db
        .select({ one: sql`1` })
        .from(node)
        .where(
          andAll(
            eq(node.dataRoomId, dataRoomId),
            eq(node.spaceType, "DATAROOM"),
            eq(node.nodeType, "DOCUMENT"),
            eq(node.status, "active"),
            eq(node.documentId, t.id),
          ),
        ),
    ),
  );
}
