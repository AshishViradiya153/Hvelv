import "server-only";

import { eq, inArray, isNull, notInArray, type DbOrTx } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import { andAll, orAll } from "@/lib/db/sqlPredicates";

import { nodeScopeKey, nodeScopeWhere, type NodeScope } from "../../ordering";

export function scopeOfRow(row: {
  spaceType: string;
  dataRoomId: string | null;
  organizationId: string;
  ownerId: string | null;
}): NodeScope {
  if (row.spaceType === "DATAROOM") {
    if (!row.dataRoomId) throw new Error("Dataroom node has no dataRoomId");
    return {
      spaceType: "DATAROOM",
      dataRoomId: row.dataRoomId,
      organizationId: row.organizationId,
    };
  }
  if (row.spaceType === "PERSONAL") {
    if (!row.ownerId) throw new Error("Personal node has no owner");
    return {
      spaceType: "PERSONAL",
      organizationId: row.organizationId,
      ownerId: row.ownerId,
    };
  }
  return { spaceType: "LIBRARY", organizationId: row.organizationId };
}

export function scopeRowKey(scope: NodeScope, parentId: string | null): string {
  return `${nodeScopeKey(scope)}:parent:${parentId ?? ""}`;
}

function parentCondition(t: typeof node, parents: readonly (string | null)[]) {
  const nonNull = parents.filter((parent): parent is string => parent !== null);
  const hasNull = parents.includes(null);
  if (hasNull && nonNull.length === 0) return isNull(t.parentId);
  if (hasNull) return orAll(isNull(t.parentId), inArray(t.parentId, nonNull));
  return inArray(t.parentId, nonNull);
}

const candidateColumns = {
  id: true,
  parentId: true,
  nameKey: true,
  spaceType: true,
  dataRoomId: true,
  organizationId: true,
  ownerId: true,
} as const;

export async function findConflictingNodeIds(
  tx: DbOrTx,
  input: {
    organizationId: string;
    nameKeys: readonly string[];
    parents: readonly (string | null)[];
  },
): Promise<Map<string, Set<string>>> {
  if (input.nameKeys.length === 0 || input.parents.length === 0) {
    return new Map();
  }
  const rows = await tx.query.node.findMany({
    columns: candidateColumns,
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, input.organizationId),
          eq(t.status, "active"),
          inArray(t.nameKey, [...input.nameKeys]),
          parentCondition(t, input.parents),
        ),
    },
  });
  const grouped = new Map<string, Set<string>>();
  for (const row of rows) {
    let scope: NodeScope;
    try {
      scope = scopeOfRow(row);
    } catch {
      continue;
    }
    const key = `${row.nameKey}|${scopeRowKey(scope, row.parentId)}`;
    const ids = grouped.get(key) ?? new Set<string>();
    ids.add(row.id);
    grouped.set(key, ids);
  }
  return grouped;
}

export async function loadConflictingNodeIds(
  tx: DbOrTx,
  input: {
    organizationId: string;
    nameKey: string;
    parents: readonly (string | null)[];
  },
): Promise<Map<string, Set<string>>> {
  const rows = await tx.query.node.findMany({
    columns: candidateColumns,
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, input.organizationId),
          eq(t.status, "active"),
          eq(t.nameKey, input.nameKey),
          parentCondition(t, input.parents),
        ),
    },
  });
  return groupByScopeRow(rows);
}

export async function loadActiveNameKeys(
  tx: DbOrTx,
  input: {
    scope: NodeScope;
    parents: readonly (string | null)[];
    excludeIds: readonly string[];
  },
): Promise<Map<string, Set<string>>> {
  const rows = await tx.query.node.findMany({
    columns: { id: true, parentId: true, nameKey: true },
    where: {
      RAW: (t) =>
        andAll(
          nodeScopeWhere(t, input.scope),
          eq(t.status, "active"),
          parentCondition(t, input.parents),
          notInArray(t.id, [...input.excludeIds]),
        ),
    },
  });
  const grouped = new Map<string, Set<string>>();
  for (const row of rows) {
    const parentKey = row.parentId ?? "";
    const keys = grouped.get(parentKey) ?? new Set<string>();
    keys.add(row.nameKey);
    grouped.set(parentKey, keys);
  }
  return grouped;
}

export type SiblingMetrics = {
  position: string | null;
  maxIndexNumber: number;
};

export async function loadSiblingMetrics(
  tx: DbOrTx,
  input: {
    scope: NodeScope;
    parents: readonly (string | null)[];
  },
): Promise<Map<string, SiblingMetrics>> {
  const rows = await tx.query.node.findMany({
    columns: { parentId: true, position: true, indexNumber: true },
    where: {
      RAW: (t) =>
        andAll(
          nodeScopeWhere(t, input.scope),
          eq(t.status, "active"),
          parentCondition(t, input.parents),
        ),
    },
  });
  const grouped = new Map<string, SiblingMetrics>();
  for (const parent of input.parents) {
    grouped.set(parent ?? "", { position: null, maxIndexNumber: 0 });
  }
  for (const row of rows) {
    const parentKey = row.parentId ?? "";
    const metrics = grouped.get(parentKey) ?? {
      position: null,
      maxIndexNumber: 0,
    };
    if (metrics.position === null || row.position > metrics.position) {
      metrics.position = row.position;
    }
    if (row.indexNumber !== null && row.indexNumber > metrics.maxIndexNumber) {
      metrics.maxIndexNumber = row.indexNumber;
    }
    grouped.set(parentKey, metrics);
  }
  return grouped;
}

function groupByScopeRow(
  rows: readonly {
    id: string;
    parentId: string | null;
    spaceType: string;
    dataRoomId: string | null;
    organizationId: string;
    ownerId: string | null;
  }[],
): Map<string, Set<string>> {
  const grouped = new Map<string, Set<string>>();
  for (const row of rows) {
    let scope: NodeScope;
    try {
      scope = scopeOfRow(row);
    } catch {
      continue;
    }
    const key = scopeRowKey(scope, row.parentId);
    const ids = grouped.get(key) ?? new Set<string>();
    ids.add(row.id);
    grouped.set(key, ids);
  }
  return grouped;
}
