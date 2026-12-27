import "server-only";

import { and, db, eq } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

export async function listDocumentDataRoomIds({
  organizationId,
  documentId,
}: {
  organizationId: string;
  documentId: string;
}): Promise<string[]> {
  const rooms = await db
    .selectDistinct({ dataRoomId: node.dataRoomId })
    .from(node)
    .where(
      and(
        eq(node.organizationId, organizationId),
        eq(node.documentId, documentId),
        eq(node.spaceType, "DATAROOM"),
        eq(node.nodeType, "DOCUMENT"),
        eq(node.status, "active"),
      ),
    );
  return rooms.flatMap((room) => (room.dataRoomId ? [room.dataRoomId] : []));
}
