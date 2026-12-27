import "server-only";

import { and, db, eq, exists, sql, type SQL, type SQLWrapper } from "@hvelv/db";
import { dataRoom, document } from "@hvelv/db/schema";

/** SQL guard: the row belongs to the organization. */
export function roomInOrg(
  dataRoomId: string | null,
  organizationId: string,
): SQL {
  return roomColumnInOrg(sql`${dataRoomId}`, organizationId);
}

/** Correlated guard for a room id supplied by the outer query (RQB `RAW`). */
export function roomColumnInOrg(
  dataRoomIdColumn: SQLWrapper,
  organizationId: string,
): SQL {
  return exists(
    db
      .select({ one: sql`1` })
      .from(dataRoom)
      .where(
        and(
          eq(dataRoom.id, dataRoomIdColumn),
          eq(dataRoom.organizationId, organizationId),
        ),
      ),
  );
}

export function documentInOrg(documentId: string, organizationId: string): SQL {
  return exists(
    db
      .select({ one: sql`1` })
      .from(document)
      .where(
        and(
          eq(document.id, documentId),
          eq(document.organizationId, organizationId),
        ),
      ),
  );
}
