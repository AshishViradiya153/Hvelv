import "server-only";

import { db, eq, isNull, ne, type DbOrTx } from "@hvelv/db";

import { nameKeyOf } from "@/features/content/server";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

export async function siblingNames(
  opts: {
    organizationId: string;
    documentId: string;
    parentId: string | null;
  },
  client: DbOrTx = db,
): Promise<Set<string>> {
  const used = new Set<string>();

  const librarySiblings = await client.query.node.findMany({
    columns: { name: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, opts.organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "DOCUMENT"),
          opts.parentId ? eq(t.parentId, opts.parentId) : isNull(t.parentId),
          eq(t.status, "active"),
          ne(t.documentId, opts.documentId),
        ),
    },
  });
  const junctions = await client.query.node.findMany({
    columns: { dataRoomId: true, parentId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.documentId, opts.documentId),
          eq(t.organizationId, opts.organizationId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
        ),
    },
  });

  for (const row of librarySiblings) {
    used.add(nameKeyOf(row.name));
  }

  if (junctions.length === 0) return used;

  const locations = [
    ...new Map(
      junctions.map((j) => [`${j.dataRoomId}:${j.parentId ?? ""}`, j] as const),
    ).values(),
  ];

  const roomSiblings = await client.query.node.findMany({
    columns: { documentId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, opts.organizationId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
          ne(t.documentId, opts.documentId),
          orAll(
            ...locations.map((junction) => {
              const dataRoomId = junction.dataRoomId as string;
              const parentId = junction.parentId ?? null;
              return andAll(
                eq(t.dataRoomId, dataRoomId),
                parentId ? eq(t.parentId, parentId) : isNull(t.parentId),
              );
            }),
          ),
        ),
    },
    with: {
      document: { columns: { name: true } },
    },
  });
  for (const row of roomSiblings) {
    if (row.document) used.add(nameKeyOf(row.document.name));
  }

  return used;
}
