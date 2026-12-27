import "server-only";

import { db } from "@hvelv/db";
import { document } from "@hvelv/db/schema";

import { roomDocumentWhere } from "@/features/datarooms/server/access/docMembershipWhere";

export type LinkPermissionDoc = {
  id: string;
  name: string;
  contentType: string | null;
};

export async function loadLinkPermissionDocs(
  organizationId: string,
  dataRoomId: string,
  documentIds: string[],
): Promise<LinkPermissionDoc[]> {
  const unique = [...new Set(documentIds)];
  if (unique.length === 0) {
    return [];
  }

  const condition = roomDocumentWhere(
    unique,
    organizationId,
    dataRoomId,
    document,
  );
  const foundRows = await db
    .select({
      id: document.id,
      name: document.name,
      contentType: document.contentType,
    })
    .from(document)
    .where(condition);
  const foundById = new Map(foundRows.map((row) => [row.id, row] as const));

  return unique.map((id) => {
    const row = foundById.get(id);
    if (row) {
      return {
        id: row.id,
        name: row.name,
        contentType: row.contentType,
      };
    }
    return { id, name: "Untitled", contentType: null };
  });
}
