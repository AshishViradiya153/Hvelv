import "server-only";

import { db, eq } from "@hvelv/db";

import { andAll } from "@/lib/db/sqlPredicates";
import { roomColumnInOrg } from "@/lib/db/tenancy";

/** Distinct dataroom ids where this document has a DOCUMENT placement. */
export async function dataroomIdsForDocument(
  documentId: string,
  organizationId: string,
  options: { status?: "active" | "trashed" | "any" } = {},
): Promise<string[]> {
  const status = options.status ?? "active";
  const placements = await db.query.node.findMany({
    columns: { dataRoomId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.documentId, documentId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "DOCUMENT"),
          ...(status === "any" ? [] : [eq(t.status, status)]),
          roomColumnInOrg(t.dataRoomId, organizationId),
        ),
    },
  });
  return [
    ...new Set(placements.flatMap((p) => (p.dataRoomId ? [p.dataRoomId] : []))),
  ].sort();
}
