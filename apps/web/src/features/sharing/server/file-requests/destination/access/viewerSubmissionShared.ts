import "server-only";

import { eq, isNull, type DbOrTx } from "@hvelv/db";
import { document, node } from "@hvelv/db/schema";

import { andAll } from "@/lib/db/sqlPredicates";

function placementScope(
  organizationId: string,
  row: PlacementLockRow,
): PlacementScope | null {
  if (row.spaceType === "DATAROOM") {
    return row.dataRoomId
      ? { spaceType: "DATAROOM", dataRoomId: row.dataRoomId, organizationId }
      : null;
  }
  if (row.spaceType === "PERSONAL") {
    return row.ownerId
      ? { spaceType: "PERSONAL", organizationId, ownerId: row.ownerId }
      : null;
  }
  return row.spaceType === "LIBRARY"
    ? { spaceType: "LIBRARY", organizationId }
    : null;
}

/** Canonical lock order matching the node service, so multi-scope docs
 * cannot invert against team syncs. */
export async function lockPlacementParents(
  tx: DbOrTx,
  organizationId: string,
  placements: ReadonlyArray<PlacementLockRow>,
): Promise<void> {
  if (placements.length === 0) return;
  const { lockNodeParents, nodeScopeKey } =
    await import("@/features/content/server");
  const byScope = new Map<
    string,
    { scope: PlacementScope; parents: Set<string | null> }
  >();
  for (const row of placements) {
    const scope = placementScope(organizationId, row);
    if (!scope) continue;
    const key = JSON.stringify(scope);
    const entry = byScope.get(key) ?? {
      scope,
      parents: new Set<string | null>(),
    };
    entry.parents.add(row.parentId ?? null);
    byScope.set(key, entry);
  }
  const ordered = [...byScope.values()].sort((a, b) => {
    const ka = `node:${nodeScopeKey(a.scope)}:parent:`;
    const kb = `node:${nodeScopeKey(b.scope)}:parent:`;
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
  for (const { scope, parents } of ordered) {
    await lockNodeParents(tx, scope, [...parents]);
  }
}

function placementKey(row: PlacementLockRow): string {
  return `${row.spaceType}|${row.dataRoomId ?? ""}|${row.ownerId ?? ""}|${row.parentId ?? ""}`;
}

/** True when a fresh placement read matches the lock snapshot; a move that
 * committed in between must surface as a clean retry, not a second lock. */
export function samePlacements(
  a: ReadonlyArray<PlacementLockRow>,
  b: ReadonlyArray<PlacementLockRow>,
): boolean {
  if (a.length !== b.length) return false;
  const keys = new Set(a.map(placementKey));
  return b.every((row) => keys.has(placementKey(row)));
}

/** Take placement advisories for a document (all statuses, like rename).
 * Outer transactions that lock the document row must call this FIRST. */
export async function lockOwnedDocParents(
  tx: DbOrTx,
  organizationId: string,
  documentId: string,
): Promise<void> {
  const rows = await tx
    .select({
      parentId: node.parentId,
      spaceType: node.spaceType,
      dataRoomId: node.dataRoomId,
      ownerId: node.ownerId,
    })
    .from(node)
    .where(
      andAll(
        eq(node.documentId, documentId),
        eq(node.organizationId, organizationId),
        eq(node.nodeType, "DOCUMENT"),
      ),
    );
  await lockPlacementParents(tx, organizationId, rows);
}

function isRetryableTxError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current != null; depth++) {
    const code = (current as { code?: unknown }).code;
    if (code === "40P01" || code === "40001") return true;
    const message = (current as { message?: unknown }).message;
    if (
      typeof message === "string" &&
      (message.includes("deadlock detected") ||
        message.includes("could not serialize access"))
    ) {
      return true;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/** One retry on PG deadlock/serialization: residual cross-transaction
 * orderings (e.g. team dashboard rename) abort cleanly and re-run. */
export async function withDeadlockRetry<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!isRetryableTxError(error)) throw error;
    return run();
  }
}

/** Soft-trash a viewer-owned collect submission in one transaction. */

export const ownedDocWhere = (opts: {
  documentId: string;
  organizationId: string;
  linkId: string;
  viewerId: string;
}) =>
  andAll(
    eq(document.id, opts.documentId),
    eq(document.organizationId, opts.organizationId),
    eq(document.sourceLinkId, opts.linkId),
    eq(document.uploadedByViewerId, opts.viewerId),
    eq(document.status, "active"),
    eq(document.isAgreement, false),
    isNull(document.deletedAt),
  );

export type PlacementLockRow = {
  parentId: string | null;
  spaceType: string;
  dataRoomId: string | null;
  ownerId: string | null;
};

export type PlacementScope =
  | { spaceType: "DATAROOM"; dataRoomId: string; organizationId: string }
  | { spaceType: "PERSONAL"; organizationId: string; ownerId: string }
  | { spaceType: "LIBRARY"; organizationId: string };
