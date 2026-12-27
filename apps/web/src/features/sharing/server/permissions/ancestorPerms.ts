import "server-only";

import { eq, inArray, type DbOrTx } from "@hvelv/db";
import { MAX_TREE_DEPTH } from "@hvelv/shared/lib/treeDepth";

import { andAll } from "@/lib/db/sqlPredicates";

type Grantee =
  | { ownerType: "LINK"; linkId: string }
  | { ownerType: "GROUP"; groupId: string };

export type EffectivePerm = { canView: boolean; canDownload: boolean };

export type PermissionRow = {
  nodeId: string;
  canView: boolean;
  canDownload: boolean;
};

export function permissionRowKey(
  ownerType: Grantee["ownerType"],
  ownerId: string,
) {
  return `${ownerType}:${ownerId}`;
}

/** Sparse permissions: a folder deny covers descendants; resolve against the nearest ancestor row. */
export async function resolveNearestAncestorPerms(
  client: DbOrTx,
  params: {
    dataRoomId: string;
    nodeIds: string[];
    grantee: Grantee;
    parentCache?: Map<string, string | null> | undefined;
    permissionRows?:
      ReadonlyMap<string, ReadonlyArray<PermissionRow>> | undefined;
  },
): Promise<Map<string, EffectivePerm>> {
  const { dataRoomId, nodeIds, grantee } = params;
  if (nodeIds.length === 0) return new Map();

  const parentById = params.parentCache ?? new Map<string, string | null>();
  const chains = new Map<string, string[]>(
    nodeIds.map((nodeId) => [nodeId, [nodeId]]),
  );

  // Kept local: the shared parent cache must only hold real room nodes, or a
  // later walk would trust an id that was never resolved in this room.
  const notInRoom = new Set<string>();

  async function ensureParents(ids: string[]): Promise<void> {
    const missing = ids.filter(
      (id) => !parentById.has(id) && !notInRoom.has(id),
    );
    if (missing.length === 0) return;
    const rows = await client.query.node.findMany({
      columns: { id: true, parentId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.dataRoomId, dataRoomId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.status, "active"),
            inArray(t.id, missing),
          ),
      },
    });
    for (const row of rows) parentById.set(row.id, row.parentId);
    // Unknown ids (deleted, or a parent pointer out of the room) have no parent.
    for (const id of missing) {
      if (!parentById.has(id)) notInRoom.add(id);
    }
  }

  let frontier = nodeIds;
  for (let depth = 0; depth < MAX_TREE_DEPTH && frontier.length > 0; depth++) {
    await ensureParents(frontier);
    const next = new Set<string>();
    for (const chain of chains.values()) {
      if (chain.length !== depth + 1) continue;
      const parentId = parentById.get(chain[chain.length - 1] ?? "");
      if (!parentId) continue;
      chain.push(parentId);
      next.add(parentId);
    }
    frontier = [...next];
  }

  // A chain can end on an id outside the room; inherit nothing from it.
  for (const chain of chains.values()) {
    while (chain.length > 1 && notInRoom.has(chain[chain.length - 1] ?? "")) {
      chain.pop();
    }
  }

  const ancestorIds = new Set(
    [...chains.values()].flat().filter((id): id is string => Boolean(id)),
  );
  if (ancestorIds.size === 0) return new Map();

  const key = permissionRowKey(
    grantee.ownerType,
    grantee.ownerType === "LINK" ? grantee.linkId : grantee.groupId,
  );
  const prefetched = params.permissionRows?.get(key);
  const rows = prefetched
    ? prefetched.filter((row) => ancestorIds.has(row.nodeId))
    : await client.query.nodePermission.findMany({
        columns: { nodeId: true, canView: true, canDownload: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.ownerType, grantee.ownerType),
              grantee.ownerType === "LINK"
                ? eq(t.linkId, grantee.linkId)
                : eq(t.groupId, grantee.groupId),
              inArray(t.nodeId, [...ancestorIds]),
            ),
        },
      });
  const rowByNode = new Map(rows.map((row) => [row.nodeId, row]));

  const result = new Map<string, EffectivePerm>();
  for (const [start, chain] of chains) {
    const rows = chain
      .map((id) => rowByNode.get(id))
      .filter((row) => row !== undefined);
    if (rows.length === 0) continue;
    // Nearest ancestor row wins (spec §7.1): an explicit child allow
    // overrides a denied folder; only the nearest row's flags apply.
    const nearest = rows[0];
    if (!nearest) continue;
    result.set(start, {
      canView: nearest.canView,
      canDownload: nearest.canDownload,
    });
  }
  return result;
}
