import "server-only";

import { db, eq, inArray, type DbOrTx } from "@hvelv/db";
import { dataRoomLinkBoardSection } from "@hvelv/db/schema";

import { normalizeSectionIds } from "@/features/datarooms/schemas/requests";
import { andAll } from "@/lib/db/sqlPredicates";

export async function linkSectionIds(
  linkId: string,
  tx: DbOrTx = db,
): Promise<string[]> {
  const rows = await tx.query.dataRoomLinkBoardSection.findMany({
    columns: { sectionId: true },
    where: { linkId },
  });
  return rows.map((r) => r.sectionId);
}

export async function linkHasSection(
  linkId: string,
  tx: DbOrTx = db,
): Promise<boolean> {
  const row = await tx.query.dataRoomLinkBoardSection.findFirst({
    columns: { id: true },
    where: { linkId },
  });
  return row != null;
}

export async function setLinkSections(input: {
  linkId: string;
  dataRoomId: string;
  sectionIds: string[] | null | undefined;
  tx?: DbOrTx | undefined;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const tx = input.tx ?? db;
  const sectionIds = normalizeSectionIds(input.sectionIds);

  if (sectionIds.length > 0) {
    const found = await tx.query.dataRoomBoardSection.findMany({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(inArray(t.id, sectionIds), eq(t.dataRoomId, input.dataRoomId)),
      },
    });
    if (found.length !== sectionIds.length) {
      return {
        ok: false,
        message: "Section is not in this data room.",
      };
    }
  }

  await tx
    .delete(dataRoomLinkBoardSection)
    .where(eq(dataRoomLinkBoardSection.linkId, input.linkId));

  if (sectionIds.length > 0) {
    await tx.insert(dataRoomLinkBoardSection).values(
      sectionIds.map((sectionId) => ({
        linkId: input.linkId,
        sectionId,
      })),
    );
  }

  return { ok: true };
}

export type RoomSections = {
  sections: Array<{ id: string; name: string }>;
  total: number;
};

export async function listRoomSections(
  dataRoomId: string,
  opts?: { tx?: DbOrTx | undefined },
): Promise<RoomSections> {
  const tx = opts?.tx ?? db;
  const rows = await tx.query.dataRoomBoardSection.findMany({
    columns: { id: true, name: true, orderIndex: true },
    where: { dataRoomId },
    orderBy: { orderIndex: "asc" },
  });
  return {
    sections: rows.map((r) => ({ id: r.id, name: r.name })),
    total: rows.length,
  };
}
