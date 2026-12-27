import { defined } from "@/lib/defined";

import "server-only";

import {
  asc,
  eq,
  inArray,
  isNull,
  sql,
  type DbOrTx,
  type SQL,
} from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import { assertCapTx, lockCap } from "@/features/billing/server";
import {
  advisoryXactLock,
  createFolderNodesBulk,
  lockNodeParents,
  MAX_TREE_DEPTH,
  nameKeyOf,
  type NodeScope,
} from "@/features/content/server";
import { lockWritableRoomTx } from "@/features/datarooms/server";
import {
  BULK_UPLOAD_FOLDER_LIMITS,
  validateBulkFolderPaths,
  type BulkFolderPathValidation,
  type BulkPathFailure,
} from "@/features/folders/server/bulk/bulkFolderPaths";
import { lockTagsTx } from "@/features/tags/server";
import { ApiError } from "@/lib/api/errors";
import type { FolderDbStatus } from "@/lib/constants";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

export type BulkCreatedFolder = {
  id: string;
  name: string;
  parentId: string | null;
};
export type BulkFolderScope =
  | {
      kind: "room";
      dataRoomId: string;
      organizationId: string;
    }
  | {
      kind: "library";
      organizationId: string;
    }
  | {
      kind: "personal";
      organizationId: string;
      ownerId: string;
    };
export type FolderPathsOptions = {
  /** Paths relative to `baseParentId`, normalized like "a/b/c"; transient keys, hierarchy is parentId. */
  paths: string[];
  ownerId: string;
  uploadedByViewerId?: string | null | undefined;
  tagIds?: string[] | undefined;
  status?: FolderDbStatus | undefined;
  /** True: an exact path is reused (drag-drop semantics). False: it is a collision and is auto-renamed. */
  reuseExisting?: boolean | undefined;
  /** Create under an existing parent folder instead of the scope root (null = root). */
  baseParentId?: string | null | undefined;
  /** Throw on the first bad path for atomic import/AI flows; default collects per-path failures. */
  strict?: boolean | undefined;
  intoSectionId?: string | null | undefined;
};
export type FolderPaths = {
  folderByPath: Map<string, string>;
  foldersByPath: Map<string, BulkCreatedFolder>;
  /** Only the folders this call actually inserted. */
  created: BulkCreatedFolder[];
  failed: BulkPathFailure[];
};
const ROOT_KEY = "__root__";
const CREATE_FOLDER_PATH_LIMITS = {
  ...BULK_UPLOAD_FOLDER_LIMITS,
  maxDepth: MAX_TREE_DEPTH,
};

function validateCreateFolderPaths(paths: string[]): BulkFolderPathValidation {
  return validateBulkFolderPaths(paths, CREATE_FOLDER_PATH_LIMITS);
}

type PathEntry = {
  normalized: string;
  segments: string[];
};
/** Level-batched read-only resolution to existing ids, so callers can count new folders first. */
export async function findFoldersByPath(
  tx: DbOrTx,
  scope: BulkFolderScope,
  baseParentId: string | null,
  status: FolderDbStatus,
  relPaths: string[],
): Promise<
  Map<
    string,
    {
      id: string;
      name: string;
      parentId: string | null;
    }
  >
> {
  const found = new Map<
    string,
    {
      id: string;
      name: string;
      parentId: string | null;
    }
  >();
  const entries = relPaths.map((normalized) => ({
    normalized,
    segments: normalized.split("/").filter(Boolean),
  }));
  if (entries.length === 0) return found;
  if (baseParentId) {
    const base = await tx.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(eq(t.id, baseParentId), scopeCondsFor(scope, status, t)),
      },
    });
    if (!base) return found;
  }
  const maxDepth = Math.max(...entries.map((e) => e.segments.length));
  const parentIdOfRel = new Map<string, string | null>([["", baseParentId]]);
  for (let depth = 1; depth <= maxDepth; depth++) {
    const levelEntries = entries.filter((e) => e.segments.length >= depth);
    if (levelEntries.length === 0) break;
    const parentRels = Array.from(
      new Set(
        levelEntries.map((e) => e.segments.slice(0, depth - 1).join("/")),
      ),
    );
    // Unresolved ancestors (undefined) must NOT collapse to root (null): a missing segment means the
    // path does not exist under the base parent — root-tail resolution would return an unrelated folder.
    const parentIds = Array.from(
      new Set(
        parentRels
          .map((rel) => parentIdOfRel.get(rel))
          .filter((id): id is string => id !== null && id !== undefined),
      ),
    );
    const hasRootParents = parentRels.some(
      (rel) => parentIdOfRel.get(rel) === null,
    );
    const neededKeys = Array.from(
      new Set(
        levelEntries.flatMap((e) => {
          const segment = e.segments[depth - 1];
          return segment ? [nameKeyOf(segment)] : [];
        }),
      ),
    );
    const children = await tx.query.node.findMany({
      columns: { id: true, name: true, parentId: true },
      where: {
        RAW: (t) => {
          const parentCond = hasRootParents
            ? parentIds.length > 0
              ? orAll(isNull(t.parentId), inArray(t.parentId, parentIds))
              : isNull(t.parentId)
            : inArray(t.parentId, parentIds);
          return andAll(
            scopeCondsFor(scope, status, t),
            parentCond,
            inArray(t.nameKey, neededKeys),
          );
        },
      },
    });
    const childrenByKey = new Map(
      children.map(
        (c) => [`${c.parentId ?? ROOT_KEY}::${nameKeyOf(c.name)}`, c] as const,
      ),
    );
    let matchedAny = false;
    for (const entry of levelEntries) {
      const parentRel = entry.segments.slice(0, depth - 1).join("/");
      const parentId = parentIdOfRel.get(parentRel);
      if (parentId === undefined) continue; // unresolved ancestor
      const seg = defined(entry.segments[depth - 1]);
      const match = childrenByKey.get(
        `${parentId ?? ROOT_KEY}::${nameKeyOf(seg)}`,
      );
      if (!match) continue;
      matchedAny = true;
      const rel = entry.segments.slice(0, depth).join("/");
      parentIdOfRel.set(rel, match.id);
      if (depth === entry.segments.length) {
        found.set(entry.normalized, {
          id: match.id,
          name: match.name,
          parentId: match.parentId,
        });
      }
    }
    if (!matchedAny) break;
  }
  return found;
}
function scopeCondsFor(
  scope: BulkFolderScope,
  status: FolderDbStatus,
  t: typeof node,
): SQL {
  return scope.kind === "room"
    ? andAll(
        eq(t.organizationId, scope.organizationId),
        eq(t.dataRoomId, scope.dataRoomId),
        eq(t.spaceType, "DATAROOM"),
        eq(t.nodeType, "FOLDER"),
        eq(t.status, status),
      )
    : scope.kind === "personal"
      ? andAll(
          eq(t.organizationId, scope.organizationId),
          eq(t.spaceType, "PERSONAL"),
          eq(t.ownerId, scope.ownerId),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, status),
        )
      : andAll(
          eq(t.organizationId, scope.organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, status),
        );
}
/** Race-safe get-or-create in one tx; an advisory lock serializes bulk creation and exact paths are reused. */
export async function createFolderPathsInContext(
  tx: DbOrTx,
  scope: BulkFolderScope,
  params: FolderPathsOptions,
): Promise<FolderPaths> {
  const status = params.status ?? "active";
  const baseParentId = params.baseParentId ?? null;
  const reuseExisting = params.reuseExisting ?? true;
  const tagIds =
    params.tagIds && params.tagIds.length > 0 ? params.tagIds : undefined;
  const pathValidation = validateCreateFolderPaths(params.paths);
  const result: FolderPaths = {
    folderByPath: new Map(),
    foldersByPath: new Map(),
    created: [],
    failed: [],
  };
  const fail = (path: string, error: string): void => {
    if (params.strict) {
      throw new ApiError({ code: "bad_request", message: `${path}: ${error}` });
    }
    result.failed.push({ path, error });
  };
  for (const failure of pathValidation.failed) {
    fail(failure.path, failure.error);
  }
  const prefixPaths = pathValidation.validPaths;
  let entries: PathEntry[] = prefixPaths.map((normalized) => ({
    normalized,
    segments: normalized.split("/").filter(Boolean),
  }));
  if (entries.length === 0) return result;
  // Org-wide for library: the folder cap claim below is org-scoped, so
  // narrowing this lock would race the cap recount.
  await advisoryXactLock(
    tx,
    scope.kind === "room"
      ? `bulk-folder-room:${scope.dataRoomId}`
      : scope.kind === "personal"
        ? `bulk-folder-personal:${scope.organizationId}:${scope.ownerId}`
        : `bulk-folder-library:${scope.organizationId}`,
  );
  // Serialize against a concurrent archive: every bulk room caller funnels
  // through here, so the row lock + writability recheck lives at the choke point.
  if (scope.kind === "room") {
    await lockWritableRoomTx(tx, scope.dataRoomId, scope.organizationId);
  }
  // Cap before parent locks.
  if (scope.kind !== "room" && status === "active") {
    await lockCap(tx, scope.organizationId, "folders");
  }
  const nodeScope: NodeScope =
    scope.kind === "room"
      ? {
          spaceType: "DATAROOM",
          dataRoomId: scope.dataRoomId,
          organizationId: scope.organizationId,
        }
      : scope.kind === "personal"
        ? {
            spaceType: "PERSONAL",
            organizationId: scope.organizationId,
            ownerId: scope.ownerId,
          }
        : { spaceType: "LIBRARY", organizationId: scope.organizationId };

  if (tagIds && tagIds.length > 0) {
    await lockTagsTx(tx, scope.organizationId, tagIds);
  }
  const idByNormalized = new Map<string, string>();
  if (baseParentId) {
    // Canonical order (as moveNode): parent advisories BEFORE row locks.
    // Taking the ancestor-chain rows first deadlocks against a concurrent
    // move onto this parent (which holds the advisory and waits on rows).
    await lockNodeParents(tx, nodeScope, [baseParentId]);
    // Scoped base lookup BEFORE the ancestor-chain row locks: a caller-supplied
    // foreign destination id must fail here, never row-lock another org's chain.
    const base = await tx.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(eq(t.id, baseParentId), scopeCondsFor(scope, status, t)),
      },
    });
    if (!base) {
      for (const entry of entries)
        fail(entry.normalized, "Parent folder not found");
      return result;
    }
    // Lock the whole ancestor chain (base included) in one id-sorted pass:
    // locking base first then ancestors inverts moveNode's row order.
    const chainResult = await tx.execute(
      sql`WITH RECURSIVE up AS (
        SELECT id, "parentId", 0 AS depth FROM node WHERE id = ${baseParentId}
        UNION ALL
        SELECT n.id, n."parentId", up.depth + 1 FROM node n JOIN up ON n.id = up."parentId"
        WHERE up.depth < ${MAX_TREE_DEPTH + 1}
      ) SELECT id, depth FROM up`,
    );
    const chainRows =
      (
        chainResult as {
          rows?:
            | Array<{ id?: string | undefined; depth?: number | undefined }>
            | undefined;
        }
      ).rows ?? [];
    const chainIds = chainRows
      .map((row) => row.id)
      .filter((id): id is string => typeof id === "string")
      .sort();
    if (chainIds.length > 0) {
      await tx
        .select({ id: node.id })
        .from(node)
        .where(inArray(node.id, chainIds))
        .orderBy(asc(node.id))
        .for("update");
    }
    const chainBaseDepth = Math.max(
      0,
      ...chainRows.map((row) => row.depth ?? 0),
    );
    // Absolute depth: relative segment counts alone let deep bases push
    // nodes past every walker's depth cap (they then vanish from trash,
    // counts, and permanent delete).
    const baseDepth = chainBaseDepth;
    const tooDeep = entries.filter(
      (entry) => baseDepth + entry.segments.length > MAX_TREE_DEPTH,
    );
    if (tooDeep.length > 0) {
      const tooDeepPaths = new Set(tooDeep.map((e) => e.normalized));
      for (const entry of tooDeep) {
        fail(
          entry.normalized,
          `Maximum folder depth of ${MAX_TREE_DEPTH} exceeded at path: ${entry.normalized}`,
        );
      }
      entries = entries.filter(
        (entry) =>
          ![...tooDeepPaths].some(
            (failed) =>
              entry.normalized === failed ||
              entry.normalized.startsWith(`${failed}/`),
          ),
      );
      if (entries.length === 0) return result;
    }
  }
  if (reuseExisting) {
    const existing = await findFoldersByPath(
      tx,
      scope,
      baseParentId,
      status,
      prefixPaths,
    );
    for (const [rel, row] of existing) {
      idByNormalized.set(rel, row.id);
      result.folderByPath.set(rel, row.id);
      result.foldersByPath.set(rel, {
        id: row.id,
        name: row.name,
        parentId: row.parentId,
      });
    }
  }
  const missing = entries.filter(
    (entry) => !idByNormalized.has(entry.normalized),
  );
  // Count only folders actually inserted.
  if (scope.kind !== "room" && status === "active" && missing.length > 0) {
    await assertCapTx(tx, scope.organizationId, "folders", missing.length);
  }
  const missingByDepth = new Map<number, PathEntry[]>();
  for (const entry of missing) {
    const depth = entry.segments.length;
    const group = missingByDepth.get(depth) ?? [];
    group.push(entry);
    missingByDepth.set(depth, group);
  }
  const sortedDepths = Array.from(missingByDepth.keys()).sort((a, b) => a - b);
  const rememberRow = (entry: PathEntry, row: BulkCreatedFolder) => {
    idByNormalized.set(entry.normalized, row.id);
    result.folderByPath.set(entry.normalized, row.id);
    result.foldersByPath.set(entry.normalized, row);
  };
  for (const depth of sortedDepths) {
    const level = defined(missingByDepth.get(depth));
    type GroupedEntry = {
      entry: PathEntry;
      parentId: string | null;
    };
    let grouped: GroupedEntry[] = [];
    const badParents: string[] = [];
    for (const entry of level) {
      const parentSegments = entry.segments.slice(0, -1);
      let parentId: string | null;
      if (parentSegments.length === 0) {
        parentId = baseParentId;
      } else {
        const parentNormalized = parentSegments.join("/");
        parentId = idByNormalized.get(parentNormalized) ?? null;
      }
      if (parentSegments.length > 0 && !parentId) {
        badParents.push(entry.normalized);
        continue;
      }
      grouped.push({ entry, parentId });
    }
    for (const path of badParents) {
      fail(path, "Parent folder could not be resolved");
    }
    if (grouped.length === 0) continue;
    // nodeScope hoisted above (canonical lock order); lock this level's
    // parents before the sibling snapshot.
    const lockParents = new Set<string | null>(grouped.map((g) => g.parentId));
    if (baseParentId) lockParents.add(baseParentId);
    await lockNodeParents(tx, nodeScope, [...lockParents]);
    if (reuseExisting) {
      // Re-resolve under parent locks: a concurrent create may have landed
      // since the pre-lock snapshot.
      const unresolved = grouped.filter(
        (g) => !idByNormalized.has(g.entry.normalized),
      );
      if (unresolved.length > 0) {
        const segmentKeys = [
          ...new Set(
            unresolved.map((g) => nameKeyOf(defined(g.entry.segments.at(-1)))),
          ),
        ];
        const parentIds = [...new Set(unresolved.map((g) => g.parentId))];
        const existingRows = await tx.query.node.findMany({
          columns: { id: true, name: true, parentId: true, nameKey: true },
          where: {
            RAW: (t) =>
              andAll(
                scopeCondsFor(scope, status, t),
                orAll(
                  ...parentIds.map((pid) =>
                    pid ? eq(t.parentId, pid) : isNull(t.parentId),
                  ),
                ),
                inArray(t.nameKey, segmentKeys),
              ),
          },
        });
        const byParentKey = new Map(
          existingRows.map(
            (r) => [`${r.parentId ?? ""}::${r.nameKey}`, r] as const,
          ),
        );
        for (const g of unresolved) {
          const row = byParentKey.get(
            `${g.parentId ?? ""}::${nameKeyOf(defined(g.entry.segments.at(-1)))}`,
          );
          if (!row) continue;
          idByNormalized.set(g.entry.normalized, row.id);
          result.folderByPath.set(g.entry.normalized, row.id);
          result.foldersByPath.set(g.entry.normalized, {
            id: row.id,
            name: row.name,
            parentId: row.parentId,
          });
        }
        grouped = grouped.filter(
          (g) => !idByNormalized.has(g.entry.normalized),
        );
        if (grouped.length === 0) continue;
      }
    }
    const bulkFolders = grouped.map((g) => ({
      key: g.entry.normalized,
      parentId: g.parentId,
      name: defined(g.entry.segments.at(-1)),
    }));
    const { created: bulkCreated, failed: bulkFailed } =
      await createFolderNodesBulk(tx, {
        scope: nodeScope,
        folders: bulkFolders,
        status,
        actorId: params.ownerId,
        uploadedByViewerId: params.uploadedByViewerId ?? null,
        tagIds,
        parentsLocked: true,
        // Sections parent only level-1 folders; forwarding deeper makes batchKeys throw
        // and rolls back the whole upload.
        intoSectionId: depth === 1 ? params.intoSectionId : undefined,
      });
    for (const f of bulkFailed) {
      fail(f.key, f.error);
    }
    const entryByNormalized = new Map(
      grouped.map((g) => [g.entry.normalized, g.entry] as const),
    );
    for (const row of bulkCreated) {
      const entry = entryByNormalized.get(row.key);
      if (!entry) continue;
      rememberRow(entry, {
        id: row.id,
        name: row.name,
        parentId: row.parentId,
      });
      result.created.push({
        id: row.id,
        name: row.name,
        parentId: row.parentId,
      });
    }
  }
  return result;
}
