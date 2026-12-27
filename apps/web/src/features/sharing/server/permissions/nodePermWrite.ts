import {
  aggregateFlags,
  type FlagRow,
} from "@/features/sharing/server/permissions/effectivePerm";
import {
  aggregateNodePerms,
  resolveEffectivePerms,
  type NodeEffectivePerm,
} from "@/features/sharing/server/permissions/effectivePerms";
import { groupAccessStillValid } from "@/features/sharing/server/permissions/groupAdmission";

import "server-only";

import { eq, inArray, isNotNull, sql, type DbOrTx } from "@hvelv/db";
import { nodePermission } from "@hvelv/db/schema";

import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { andAll } from "@/lib/db/sqlPredicates";

/** Serialize all writers of one grantee, not just the diff path. */
export async function lockGrantee(
  tx: DbOrTx,
  grantee: NodePermGrantee,
): Promise<void> {
  const key =
    grantee.ownerType === "LINK"
      ? `linkperms:${grantee.linkId}`
      : `groupperms:${grantee.groupId}`;
  await advisoryXactLock(tx, key);
}
/** Serialize pending-review writers of one room against each other. */
export async function lockRoomScope(
  tx: DbOrTx,
  dataRoomId: string,
): Promise<void> {
  await advisoryXactLock(tx, `roomperms:${dataRoomId}`);
}

export type NodePermGrantee =
  | {
      ownerType: "LINK";
      linkId: string;
    }
  | {
      ownerType: "GROUP";
      groupId: string;
    };
export type NodePermTarget = {
  /** Content-level target: folder id (== node id) or document id. */
  documentId?: string | null | undefined;
  folderId?: string | null | undefined;
};
/** Resolve content targets to node ids in one room (batched, no N+1). */
export async function resolveTargetNodeIds(
  tx: DbOrTx,
  dataRoomId: string,
  targets: NodePermTarget[],
): Promise<Map<string, string[]>> {
  const docIds = [
    ...new Set(
      targets.map((t) => t.documentId).filter((id): id is string => !!id),
    ),
  ];
  const docNodeMap = new Map<string, string[]>();
  if (docIds.length > 0) {
    const nodes = await tx.query.node.findMany({
      columns: { id: true, documentId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.dataRoomId, dataRoomId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
            inArray(t.documentId, docIds),
          ),
      },
    });
    for (const n of nodes) {
      if (!n.documentId) continue;
      const list = docNodeMap.get(n.documentId) ?? [];
      list.push(n.id);
      docNodeMap.set(n.documentId, list);
    }
  }
  const out = new Map<string, string[]>();
  for (const t of targets) {
    if (t.folderId) {
      out.set(`folder:${t.folderId}`, [t.folderId]);
    } else if (t.documentId) {
      out.set(`doc:${t.documentId}`, docNodeMap.get(t.documentId) ?? []);
    }
  }
  return out;
}
/** Existing explicit rows for a grantee over a node set. */
export async function loadGranteeNodePerms(
  tx: DbOrTx,
  grantee: NodePermGrantee,
  nodeIds: string[],
): Promise<
  Map<
    string,
    {
      canView: boolean;
      canDownload: boolean;
    }
  >
> {
  const map = new Map<
    string,
    {
      canView: boolean;
      canDownload: boolean;
    }
  >();
  if (nodeIds.length === 0) return map;
  const rows = await tx.query.nodePermission.findMany({
    columns: { nodeId: true, canView: true, canDownload: true },
    where: {
      RAW: (t) =>
        andAll(
          grantee.ownerType === "LINK"
            ? eq(t.linkId, grantee.linkId)
            : eq(t.groupId, grantee.groupId),
          eq(t.ownerType, grantee.ownerType),
          inArray(t.nodeId, nodeIds),
        ),
    },
  });
  for (const r of rows) {
    map.set(r.nodeId, { canView: r.canView, canDownload: r.canDownload });
  }
  return map;
}
/** Batched variant across links sharing one node set (approve-each). */
export async function loadLinksNodePerms(
  tx: DbOrTx,
  linkIds: string[],
  nodeIds: string[],
): Promise<
  Map<
    string,
    Map<
      string,
      {
        canView: boolean;
        canDownload: boolean;
      }
    >
  >
> {
  const out = new Map<
    string,
    Map<
      string,
      {
        canView: boolean;
        canDownload: boolean;
      }
    >
  >();
  if (linkIds.length === 0 || nodeIds.length === 0) return out;
  const rows = await tx.query.nodePermission.findMany({
    columns: { linkId: true, nodeId: true, canView: true, canDownload: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.ownerType, "LINK"),
          inArray(t.linkId, linkIds),
          inArray(t.nodeId, nodeIds),
        ),
    },
  });
  for (const r of rows) {
    if (!r.linkId) continue;
    const perLink =
      out.get(r.linkId) ??
      new Map<string, { canView: boolean; canDownload: boolean }>();
    perLink.set(r.nodeId, { canView: r.canView, canDownload: r.canDownload });
    out.set(r.linkId, perLink);
  }
  return out;
}
export type NodePermOp =
  | {
      nodeIds: string[];
      canView: boolean;
      canDownload: boolean;
      pendingReview?: boolean | undefined;
    }
  | {
      nodeIds: string[];
      delete: true;
    };
function granteeColumns(grantee: NodePermGrantee) {
  return grantee.ownerType === "LINK"
    ? { linkId: grantee.linkId }
    : { groupId: grantee.groupId };
}
function granteeFilter(grantee: NodePermGrantee) {
  return grantee.ownerType === "LINK"
    ? andAll(
        eq(nodePermission.linkId, grantee.linkId),
        eq(nodePermission.ownerType, "LINK"),
      )
    : andAll(
        eq(nodePermission.groupId, grantee.groupId),
        eq(nodePermission.ownerType, "GROUP"),
      );
}
export async function writeNodePermissions(
  tx: DbOrTx,
  grantee: NodePermGrantee,
  ops: NodePermOp[],
  options: {
    /** Inherited/pending rows must never overwrite an explicit concurrent row. */
    onConflictDoNothing?: boolean | undefined;
  } = {},
): Promise<{
  changed: number;
}> {
  const now = new Date();
  let changed = 0;
  const upserts = ops.filter(
    (
      op,
    ): op is Extract<
      NodePermOp,
      {
        canView: boolean;
      }
    > => !("delete" in op),
  );
  const deletes = ops.filter(
    (
      op,
    ): op is Extract<
      NodePermOp,
      {
        delete: true;
      }
    > => "delete" in op,
  );
  const CHUNK = 500;
  const upsertRows = upserts.flatMap((op) =>
    op.nodeIds.map((nodeId) => ({
      ownerType: grantee.ownerType,
      ...granteeColumns(grantee),
      nodeId,
      canView: op.canView,
      canDownload: op.canDownload,
      pendingReview: op.pendingReview ?? false,
    })),
  );
  for (let i = 0; i < upsertRows.length; i += CHUNK) {
    const chunk = upsertRows.slice(i, i + CHUNK);
    const target =
      grantee.ownerType === "LINK"
        ? [nodePermission.linkId, nodePermission.nodeId]
        : [nodePermission.groupId, nodePermission.nodeId];
    // Unique indexes are partial (grantee IS NOT NULL) - the arbiter must
    // carry the predicate or Postgres rejects the statement (42P10).
    const targetWhere =
      grantee.ownerType === "LINK"
        ? isNotNull(nodePermission.linkId)
        : isNotNull(nodePermission.groupId);
    const insert = tx.insert(nodePermission).values(chunk);
    const result = await (
      options.onConflictDoNothing
        ? insert.onConflictDoNothing({ target, where: targetWhere })
        : insert.onConflictDoUpdate({
            target,
            targetWhere,
            set: {
              canView: sql`excluded."canView"`,
              canDownload: sql`excluded."canDownload"`,
              // An explicit write is a decision: it is no longer pending.
              pendingReview: sql`excluded."pendingReview"`,
              updatedAt: now,
            },
          })
    ).returning({ nodeId: nodePermission.nodeId });
    changed += result.length;
  }
  const deleteIds = [...new Set(deletes.flatMap((op) => op.nodeIds))];
  for (let i = 0; i < deleteIds.length; i += CHUNK) {
    const chunk = deleteIds.slice(i, i + CHUNK);
    const result = await tx
      .delete(nodePermission)
      .where(
        andAll(granteeFilter(grantee), inArray(nodePermission.nodeId, chunk)),
      )
      .returning({ nodeId: nodePermission.nodeId });
    changed += result.length;
  }
  return { changed };
}
/** Fan-out invariant: placements agree; OR is the fallback, normalized per placement like viewers. */
export function aggregateTargetFlags(rows: FlagRow[]): {
  canView: boolean;
  canDownload: boolean;
  hasRow: boolean;
} {
  return aggregateFlags(rows, {
    defaultView: true,
    defaultDownload: false,
    defaultsWhenEmpty: true,
  });
}
export type DocEnforcementFlags = {
  placed: boolean;
  effective: NodeEffectivePerm;
};
/** Enforcement lookup for one document; OR matches any granted placement. */
export async function loadDocEnforcementFlags(
  dbOrTx: DbOrTx,
  params: {
    dataRoomId: string;
    documentId: string;
    linkId: string;
    audienceType: "GENERAL" | "GROUP" | "TEAM";
    groupId?: string | null | undefined;
    linkAllowDownload: boolean;
    downloadOnly?: boolean | undefined;
    isPreview?: boolean | undefined;
    /** Opt-in fused admission: GROUP access revalidated against live
     * membership when viewerId provided (incl. null); previews skip. */
    organizationId?: string | undefined;
    viewerId?: string | null | undefined;
  },
): Promise<DocEnforcementFlags> {
  if (
    params.viewerId !== undefined &&
    params.audienceType === "GROUP" &&
    !params.isPreview
  ) {
    const admitted = await groupAccessStillValid({
      audienceType: params.audienceType,
      groupId: params.groupId ?? null,
      viewerId: params.viewerId,
      organizationId: params.organizationId,
    });
    if (!admitted) {
      return {
        placed: true,
        effective: { canView: false, canDownload: false, source: "default" },
      };
    }
  }
  const placements = await dbOrTx.query.node.findMany({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.dataRoomId, params.dataRoomId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.documentId, params.documentId),
          eq(t.status, "active"),
        ),
    },
  });
  const nodeIds = placements.map((n) => n.id);
  if (nodeIds.length === 0) {
    // Not in this room: there is no permission to evaluate, and a missing
    // row must not fall back to "viewable".
    return {
      placed: false,
      effective: { canView: false, canDownload: false, source: "default" },
    };
  }
  const perms = await resolveEffectivePerms(dbOrTx, {
    dataRoomId: params.dataRoomId,
    nodeIds,
    linkId: params.linkId,
    audienceType: params.audienceType,
    viewGroupId: params.groupId ?? null,
    linkAllowDownload: params.linkAllowDownload,
    downloadOnlyByNodeId: params.downloadOnly
      ? new Map(nodeIds.map((id) => [id, true]))
      : undefined,
    isPreview: params.isPreview,
  });
  return { placed: true, effective: aggregateNodePerms(perms, nodeIds) };
}
