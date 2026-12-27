import { defined } from "@/lib/defined";

import "server-only";

import { db, eq, inArray } from "@hvelv/db";

import { andAll } from "@/lib/db/sqlPredicates";
import { roomInOrg } from "@/lib/db/tenancy";

export function groupItemsByDepth<T>(
  items: T[],
  getDepth: (item: T) => number,
): Map<number, T[]> {
  const itemsByDepth = new Map<number, T[]>();
  for (const item of items) {
    const depth = getDepth(item);
    const group = itemsByDepth.get(depth);
    if (group) {
      group.push(item);
    } else {
      itemsByDepth.set(depth, [item]);
    }
  }
  return itemsByDepth;
}
export type DepthSortableFolder = {
  id: string;
  parentId: string | null;
  position?: string | null | undefined;
};
/** Depth-orders a subtree so parents precede children; out-of-set parents and corrupt cycles are depth 0. */
export function sortFoldersByDepth<T extends DepthSortableFolder>(
  folders: T[],
  inSet: ReadonlySet<string>,
): {
  ordered: T[];
  depthById: Map<string, number>;
} {
  const byId = new Map(folders.map((f) => [f.id, f] as const));
  const depthById = new Map<string, number>();
  const visiting = new Set<string>();
  const compute = (id: string): number => {
    if (depthById.has(id)) {
      return defined(depthById.get(id));
    }
    if (visiting.has(id)) {
      return 0; // cycle - treat as a root so we don't recurse forever
    }
    visiting.add(id);
    try {
      const f = byId.get(id);
      if (!f || f.parentId === null || !inSet.has(f.parentId)) {
        depthById.set(id, 0);
        return 0;
      }
      const d = compute(f.parentId) + 1;
      depthById.set(id, d);
      return d;
    } finally {
      visiting.delete(id);
    }
  };
  for (const f of folders) {
    compute(f.id);
  }
  const ordered = folders.toSorted((a, b) => {
    const da = defined(depthById.get(a.id));
    const db = defined(depthById.get(b.id));
    if (da !== db) {
      return da - db;
    }
    // Curated sibling order (fractional position), nulls last like the DB.
    // Byte comparison (not localeCompare): matches COLLATE "C" ordering.
    if (a.position !== b.position) {
      if (a.position == null) return 1;
      if (b.position == null) return -1;
      return a.position < b.position ? -1 : 1;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return { ordered, depthById };
}
async function resolveFolderNames(
  roomId: string,
  organizationId: string,
  folderIds: Iterable<string | null | undefined>,
): Promise<Map<string, string>> {
  const ids = [
    ...new Set([...folderIds].filter((id): id is string => Boolean(id))),
  ];
  if (ids.length === 0) return new Map();
  const rows = await db.query.node.findMany({
    columns: { id: true, name: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, ids),
          eq(t.dataRoomId, roomId),
          roomInOrg(roomId, organizationId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "FOLDER"),
        ),
    },
  });
  return new Map(rows.map((row) => [row.id, row.name] as const));
}
export async function foldersWithParents(
  roomId: string,
  organizationId: string,
  folders: Array<{
    id: string;
    name: string;
    parentId: string | null;
  }>,
): Promise<
  Array<{
    id: string;
    name: string;
    parentFolderName: string | null;
  }>
> {
  const nameById = new Map(folders.map((folder) => [folder.id, folder.name]));
  const missingParentIds = [
    ...new Set(
      folders.flatMap((folder) => {
        const parentId = folder.parentId;
        if (!parentId || nameById.has(parentId)) return [];
        return [parentId];
      }),
    ),
  ];
  if (missingParentIds.length > 0) {
    const parentNames = await resolveFolderNames(
      roomId,
      organizationId,
      missingParentIds,
    );
    for (const [id, name] of parentNames) {
      nameById.set(id, name);
    }
  }
  return folders.map((folder) => ({
    id: folder.id,
    name: folder.name,
    parentFolderName: folder.parentId
      ? (nameById.get(folder.parentId) ?? null)
      : null,
  }));
}
