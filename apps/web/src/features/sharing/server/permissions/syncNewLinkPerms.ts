import "server-only";

import {
  count,
  db,
  eq,
  inArray,
  isNotNull,
  isNull,
  type DbOrTx,
} from "@hvelv/db";
import { node, nodePermission } from "@hvelv/db/schema";
import { MAX_TREE_DEPTH } from "@hvelv/shared/lib/treeDepth";

import {
  roomNewContentPolicyEnum,
  type DataroomNewContentPolicy,
} from "@/features/datarooms/server";
import { advisoryXactLockMany } from "@/lib/db/advisoryLock";
import { andAll } from "@/lib/db/sqlPredicates";

type DataroomLinkMeta = {
  id: string;
  dataroomNewContentPermissionPolicy: DataroomNewContentPolicy | null;
  audienceType: "GENERAL" | "GROUP" | "TEAM";
  groupId: string | null;
};
type DataroomLinkSyncRow = {
  id: string;
  dataroomNewContentPermissionPolicy: DataroomNewContentPolicy | null;
  audienceType: "GENERAL" | "GROUP" | "TEAM";
  groupId: string | null;
};
type DataroomLinkSyncContext = {
  links: DataroomLinkSyncRow[];
  granularIds: Set<string>;
  dataRoomId: string;
};
type ItemFlags = {
  canView: boolean;
  canDownload: boolean;
};
const DENIED_ITEM_PERMISSIONS: ItemFlags = {
  canView: false,
  canDownload: false,
};
async function granularLinkIdSet(
  client: DbOrTx,
  linkIds: string[],
): Promise<Set<string>> {
  if (linkIds.length === 0) return new Set();
  const grouped = await client
    .select({
      linkId: nodePermission.linkId,
      rowCount: count(),
    })
    .from(nodePermission)
    .where(
      andAll(
        eq(nodePermission.ownerType, "LINK"),
        inArray(nodePermission.linkId, linkIds),
        // Pending hides are not an admin's choice: they make no link granular.
        eq(nodePermission.pendingReview, false),
      ),
    )
    .groupBy(nodePermission.linkId);
  const result = new Set<string>();
  for (const g of grouped) {
    if (g.rowCount > 0 && g.linkId) result.add(g.linkId);
  }
  return result;
}

/** "inherit" resolves to the acting member's default once, at write time:
 *  visibility must not depend on who later uploads into the room. */
export async function resolveLinkNewContentPolicy(
  client: DbOrTx,
  actorUserId: string,
  value: DataroomNewContentPolicy | "inherit" | null | undefined,
): Promise<DataroomNewContentPolicy> {
  if (value && value !== "inherit") return value;
  const prefs = await client.query.UserPreferences.findFirst({
    columns: { dataroomNewContentPermissionPolicy: true },
    where: { userId: actorUserId },
  });
  return roomNewContentPolicyEnum.parse(
    prefs?.dataroomNewContentPermissionPolicy ?? "AUTO_INCLUDE",
  );
}

/** Links store a resolved policy; a missing one is the system default. */
function effectiveNewFilePolicy(
  link: DataroomLinkMeta,
): DataroomNewContentPolicy {
  return link.dataroomNewContentPermissionPolicy ?? "AUTO_INCLUDE";
}

async function loadDataroomLinkSyncContext(
  client: DbOrTx,
  dataRoomId: string,
): Promise<DataroomLinkSyncContext | null> {
  const links = await client.query.Link.findMany({
    columns: {
      id: true,
      dataroomNewContentPermissionPolicy: true,
      audienceType: true,
      groupId: true,
    },
    where: {
      dataRoomId,
      linkType: "DATAROOM_LINK",
      isArchived: false,
      isActive: true,
    },
  });
  if (links.length === 0) return null;
  const rowGranularIds = await granularLinkIdSet(
    client,
    links.map((l) => l.id),
  );
  // EXCLUDE/APPROVE_EACH must apply even to a link with no rows yet,
  // otherwise new content is visible until an unrelated permission is set.
  const policyGranularIds = links
    .filter((link) => effectiveNewFilePolicy(link) !== "AUTO_INCLUDE")
    .map((link) => link.id);
  const granularIds = new Set([...rowGranularIds, ...policyGranularIds]);
  return { links, granularIds, dataRoomId };
}
type NewContentItemTarget =
  | {
      kind: "document";
      documentId: string;
    }
  | {
      kind: "folder";
      folderId: string;
    };
function splitLinksByPolicy(pending: DataroomLinkSyncRow[]): {
  autoLinks: DataroomLinkSyncRow[];
  excludeLinks: DataroomLinkSyncRow[];
  approveLinks: DataroomLinkSyncRow[];
} {
  const autoLinks: DataroomLinkSyncRow[] = [];
  const excludeLinks: DataroomLinkSyncRow[] = [];
  const approveLinks: DataroomLinkSyncRow[] = [];
  for (const link of pending) {
    const policy = effectiveNewFilePolicy(link);
    if (policy === "AUTO_INCLUDE") autoLinks.push(link);
    else if (policy === "EXCLUDE") excludeLinks.push(link);
    else approveLinks.push(link);
  }
  return { autoLinks, excludeLinks, approveLinks };
}
async function insertNodePermissionRows(
  client: DbOrTx,
  rows: Array<{
    ownerType: "LINK";
    linkId: string;
    nodeIds: string[];
    canView: boolean;
    canDownload: boolean;
    pendingReview: boolean;
  }>,
): Promise<void> {
  const flat = rows.flatMap((row) =>
    row.nodeIds.map((nodeId) => ({
      ownerType: "LINK" as const,
      linkId: row.linkId,
      nodeId,
      canView: row.canView,
      canDownload: row.canDownload,
      pendingReview: row.pendingReview,
    })),
  );
  if (flat.length === 0) return;
  const write = async (tx: DbOrTx) => {
    // Deterministic lock order; two syncs must not deadlock. One unnest
    // round trip for all grantee locks, then one chunked insert for all
    // links (was: lock + insert statement per link inside the caller's tx).
    const linkIds = [...new Set(flat.map((row) => row.linkId))].sort();
    await advisoryXactLockMany(
      tx,
      linkIds.map((linkId) => `linkperms:${linkId}`),
    );
    // A concurrent admin grant is authoritative; never overwrite it with
    // an inherited/pending value (ON CONFLICT DO NOTHING does exactly that).
    for (let i = 0; i < flat.length; i += 500) {
      await tx
        .insert(nodePermission)
        .values(flat.slice(i, i + 500))
        .onConflictDoNothing({
          target: [nodePermission.linkId, nodePermission.nodeId],
          where: isNotNull(nodePermission.linkId),
        });
    }
  };
  // In the caller's transaction when given one, so the rows commit with the
  // placement they protect; otherwise in a transaction of their own.
  if (client === db) await db.transaction(write);
  else await write(client);
}
async function syncNewContentPerms(
  client: DbOrTx,
  ctx: DataroomLinkSyncContext,
  granularLinks: DataroomLinkSyncRow[],
  targets: NewContentItemTarget[],
  hideFromAllLinks: boolean,
): Promise<void> {
  if (granularLinks.length === 0 || targets.length === 0) return;
  const { resolveTargetNodeIds } =
    await import("@/features/sharing/server/permissions/nodePermWrite");
  // One target and one existing-row lookup per batch; per-target selects
  // would be hundreds of round-trips.
  const nodeIdsByTarget = await resolveTargetNodeIds(
    client,
    ctx.dataRoomId,
    targets.map((target) =>
      target.kind === "document"
        ? { documentId: target.documentId }
        : { folderId: target.folderId },
    ),
  );
  const items = targets.flatMap((target) => {
    const key =
      target.kind === "document"
        ? `doc:${target.documentId}`
        : `folder:${target.folderId}`;
    const nodeIds = nodeIdsByTarget.get(key) ?? [];
    return nodeIds.length > 0 ? [{ target, nodeIds }] : [];
  });
  if (items.length === 0) return;

  const allNodeIds = [...new Set(items.flatMap((item) => item.nodeIds))];
  const linkIds = granularLinks.map((link) => link.id);
  const existingRows = await client
    .select({ linkId: nodePermission.linkId, nodeId: nodePermission.nodeId })
    .from(nodePermission)
    .where(
      andAll(
        eq(nodePermission.ownerType, "LINK"),
        inArray(nodePermission.linkId, linkIds),
        inArray(nodePermission.nodeId, allNodeIds),
      ),
    );
  const hasRow = new Set(
    existingRows
      .map((row) => (row.linkId ? `${row.linkId}\t${row.nodeId}` : null))
      .filter((key): key is string => Boolean(key)),
  );

  // AUTO_INCLUDE writes nothing: row-less content inherits the nearest
  // ancestor at read time, so later folder changes stay authoritative.
  const { excludeLinks, approveLinks } = splitLinksByPolicy(granularLinks);
  // APPROVE_EACH quarantines documents. Folders stay visible: a folder deny
  // would dominate every child and make per-file approval impossible.
  const denyLinks = hideFromAllLinks
    ? granularLinks.map((link) => ({ link, documentsOnly: false }))
    : [
        ...excludeLinks.map((link) => ({ link, documentsOnly: false })),
        ...approveLinks.map((link) => ({ link, documentsOnly: true })),
      ];
  if (denyLinks.length === 0) return;

  const rows = denyLinks.flatMap(({ link, documentsOnly }) => {
    const nodeIds = items
      .filter((item) => !documentsOnly || item.target.kind === "document")
      .flatMap((item) => item.nodeIds)
      .filter((nodeId) => !hasRow.has(`${link.id}\t${nodeId}`));
    const unique = [...new Set(nodeIds)];
    return unique.length > 0
      ? [
          {
            ownerType: "LINK" as const,
            linkId: link.id,
            nodeIds: unique,
            ...DENIED_ITEM_PERMISSIONS,
            // A visitor upload's hide is lifted on approval; a policy deny stays.
            pendingReview: hideFromAllLinks,
          },
        ]
      : [];
  });
  await insertNodePermissionRows(client, rows);
}
/** Granular links whose stored policy is APPROVE_EACH. */
export async function listApproveEachLinks(params: {
  dataRoomId: string;
}): Promise<
  Array<{
    id: string;
    name: string | null;
  }>
> {
  const links = await db.query.Link.findMany({
    columns: {
      id: true,
      name: true,
      dataroomNewContentPermissionPolicy: true,
      audienceType: true,
      groupId: true,
    },
    where: {
      dataRoomId: params.dataRoomId,
      linkType: "DATAROOM_LINK",
      isArchived: false,
      isActive: true,
    },
  });
  if (links.length === 0) return [];
  const out: Array<{
    id: string;
    name: string | null;
  }> = [];
  for (const link of links) {
    if (effectiveNewFilePolicy(link) === "APPROVE_EACH") {
      out.push({ id: link.id, name: link.name });
    }
  }
  return out;
}
/** Each id must be a granular APPROVE_EACH link in this room. */
export async function assertApproveEligibleLinks(params: {
  organizationId: string;
  dataRoomId: string;
  linkIds: string[];
}): Promise<
  | {
      ok: true;
    }
  | {
      ok: false;
      error: string;
    }
> {
  const unique = [...new Set(params.linkIds)];
  if (unique.length === 0) {
    return { ok: false, error: "No links provided" };
  }
  const links = await db.query.Link.findMany({
    columns: {
      id: true,
      dataroomNewContentPermissionPolicy: true,
      audienceType: true,
      groupId: true,
    },
    where: {
      id: { in: unique },
      organizationId: params.organizationId,
      dataRoomId: params.dataRoomId,
      linkType: "DATAROOM_LINK",
      isArchived: false,
      isActive: true,
    },
  });
  if (links.length !== unique.length) {
    return { ok: false, error: "One or more links are invalid" };
  }
  const byId = new Map(links.map((l) => [l.id, l]));
  for (const id of unique) {
    const link = byId.get(id);
    if (!link) return { ok: false, error: "One or more links are invalid" };
    if (effectiveNewFilePolicy(link) !== "APPROVE_EACH") {
      return {
        ok: false,
        error: "One or more links are not eligible for this action",
      };
    }
  }
  return { ok: true };
}
/** Folders first so children inherit. Run in the placing transaction, or
 *  "exclude new content" links briefly (or forever, on failure) see new items. */
export async function syncNewContentLinkPerms(params: {
  client?: DbOrTx | undefined;
  dataRoomId: string;
  folders?:
    | Array<{
        roomFolderId: string;
        parentRoomFolderId: string | null;
      }>
    | undefined;
  documents?:
    | Array<{
        documentId: string;
        roomFolderId: string | null;
      }>
    | undefined;
  /** Visitor uploads: hidden from every room link until the team shares them. */
  hideFromAllLinks?: boolean | undefined;
}): Promise<void> {
  const {
    dataRoomId,
    folders = [],
    documents = [],
    hideFromAllLinks = false,
  } = params;
  if (folders.length === 0 && documents.length === 0) return;
  const client = params.client ?? db;
  const { lockRoomScope } =
    await import("@/features/sharing/server/permissions/nodePermWrite");
  await lockRoomScope(client, dataRoomId);
  // The node marker is the review state itself: set even with no links yet,
  // so a link created later still hides the upload.
  if (hideFromAllLinks) {
    await markPendingReview(client, dataRoomId, {
      folderIds: folders.map((folder) => folder.roomFolderId),
      documentIds: documents.map((item) => item.documentId),
    });
  }
  const ctx = await loadDataroomLinkSyncContext(client, dataRoomId);
  if (!ctx) return;
  const targetLinks = hideFromAllLinks
    ? ctx.links
    : ctx.links.filter((l) => ctx.granularIds.has(l.id));
  if (targetLinks.length === 0) return;
  await syncNewContentPerms(
    client,
    ctx,
    targetLinks,
    [
      ...folders.map((folder) => ({
        kind: "folder" as const,
        folderId: folder.roomFolderId,
      })),
      ...documents.map((item) => ({
        kind: "document" as const,
        documentId: item.documentId,
      })),
    ],
    hideFromAllLinks,
  );
}

async function markPendingReview(
  client: DbOrTx,
  dataRoomId: string,
  targets: { folderIds: string[]; documentIds: string[] },
): Promise<void> {
  const { resolveTargetNodeIds } =
    await import("@/features/sharing/server/permissions/nodePermWrite");
  const byTarget = await resolveTargetNodeIds(client, dataRoomId, [
    ...targets.folderIds.map((folderId) => ({ folderId })),
    ...targets.documentIds.map((documentId) => ({ documentId })),
  ]);
  const nodeIds = [...new Set([...byTarget.values()].flat())];
  if (nodeIds.length === 0) return;
  await client
    .update(node)
    .set({ pendingReview: "NEW" })
    .where(andAll(inArray(node.id, nodeIds), isNull(node.pendingReview)));
}

/** A link that joins a room after a visitor upload (created, moved, copied)
 *  gets the same pending hides, or it would show the upload unreviewed. */
export async function seedPendingHidesForLink(
  tx: DbOrTx,
  params: { linkId: string; dataRoomId: string },
): Promise<void> {
  const { lockRoomScope } =
    await import("@/features/sharing/server/permissions/nodePermWrite");
  await lockRoomScope(tx, params.dataRoomId);
  // Trashed too: a restore keeps the node, and so must keep the hide.
  const pending = await tx
    .select({ nodeId: node.id })
    .from(node)
    .where(
      andAll(
        eq(node.dataRoomId, params.dataRoomId),
        isNotNull(node.pendingReview),
      ),
    );
  if (pending.length === 0) return;
  await insertNodePermissionRows(tx, [
    {
      ownerType: "LINK",
      linkId: params.linkId,
      nodeIds: pending.map((row) => row.nodeId),
      ...DENIED_ITEM_PERMISSIONS,
      pendingReview: true,
    },
  ]);
}

/** Batch form of seedPendingHidesForLink for room copies: one room-scope
 * lock + one pending-node select for every new link (was repeated per link). */
export async function seedPendingHidesForLinks(
  tx: DbOrTx,
  params: { linkIds: string[]; dataRoomId: string },
): Promise<void> {
  if (params.linkIds.length === 0) return;
  const { lockRoomScope } =
    await import("@/features/sharing/server/permissions/nodePermWrite");
  await lockRoomScope(tx, params.dataRoomId);
  // Trashed too: a restore keeps the node, and so must keep the hide.
  const pending = await tx
    .select({ nodeId: node.id })
    .from(node)
    .where(
      andAll(
        eq(node.dataRoomId, params.dataRoomId),
        isNotNull(node.pendingReview),
      ),
    );
  if (pending.length === 0) return;
  const pendingIds = pending.map((row) => row.nodeId);
  await insertNodePermissionRows(
    tx,
    params.linkIds.map((linkId) => ({
      ownerType: "LINK" as const,
      linkId,
      nodeIds: pendingIds,
      ...DENIED_ITEM_PERMISSIONS,
      pendingReview: true,
    })),
  );
}

/** Approving an upload clears review markers and pending hides; first uploads get new-content policy. */
export async function publishPendingUpload(
  tx: DbOrTx,
  params: { dataRoomId: string; documentId: string },
): Promise<{ linkIds: string[] }> {
  const { dataRoomId, documentId } = params;
  const { lockRoomScope } =
    await import("@/features/sharing/server/permissions/nodePermWrite");
  await lockRoomScope(tx, dataRoomId);
  const placements = await tx.query.node.findMany({
    columns: { id: true, parentId: true, pendingReview: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.dataRoomId, dataRoomId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.documentId, documentId),
          eq(t.status, "active"),
        ),
    },
  });
  const pendingStates = placements.flatMap((p) =>
    p.pendingReview ? [p.pendingReview] : [],
  );
  // Nothing pending: it was already shared, so its policy must not apply anew.
  if (pendingStates.length === 0) return { linkIds: [] };

  // Folders above the placements, nearest first.
  const parentById = new Map<string, string | null>();
  const pendingFolders = new Set<string>();
  let frontier = [
    ...new Set(placements.map((p) => p.parentId).filter((id) => id != null)),
  ] as string[];
  for (let depth = 0; depth < MAX_TREE_DEPTH && frontier.length > 0; depth++) {
    const rows = await tx.query.node.findMany({
      columns: { id: true, parentId: true, pendingReview: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.dataRoomId, dataRoomId),
            eq(t.spaceType, "DATAROOM"),
            inArray(t.id, frontier),
          ),
      },
    });
    for (const row of rows) {
      parentById.set(row.id, row.parentId);
      if (row.pendingReview) pendingFolders.add(row.id);
    }
    frontier = rows
      .map((r) => r.parentId)
      .filter((id): id is string => id != null && !parentById.has(id));
  }

  const candidates = [...placements.map((p) => p.id), ...pendingFolders];
  await tx
    .update(node)
    .set({ pendingReview: null })
    .where(inArray(node.id, candidates));
  const lifted = await tx
    .delete(nodePermission)
    .where(
      andAll(
        eq(nodePermission.ownerType, "LINK"),
        eq(nodePermission.pendingReview, true),
        inArray(nodePermission.nodeId, candidates),
      ),
    )
    .returning({ linkId: nodePermission.linkId });

  if (pendingStates.includes("NEW")) {
    await syncNewContentLinkPerms({
      client: tx,
      dataRoomId,
      folders: [...pendingFolders].map((id) => ({
        roomFolderId: id,
        parentRoomFolderId: parentById.get(id) ?? null,
      })),
      documents: [
        { documentId, roomFolderId: placements[0]?.parentId ?? null },
      ],
    });
  }
  return {
    linkIds: [
      ...new Set(lifted.flatMap((row) => (row.linkId ? [row.linkId] : []))),
    ],
  };
}

/** A visitor editing a team-shared file returns it to review; explicitly granted links keep it (perms are per doc). */
export async function markUpdatedForReview(
  client: DbOrTx,
  params: { documentId: string },
): Promise<void> {
  const roomRows = await client
    .select({ dataRoomId: node.dataRoomId })
    .from(node)
    .where(
      andAll(
        eq(node.documentId, params.documentId),
        eq(node.spaceType, "DATAROOM"),
        eq(node.nodeType, "DOCUMENT"),
      ),
    );
  const { lockRoomScope } =
    await import("@/features/sharing/server/permissions/nodePermWrite");
  for (const dataRoomId of [...new Set(roomRows.map((row) => row.dataRoomId))]
    .filter((id): id is string => Boolean(id))
    .sort()) {
    await lockRoomScope(client, dataRoomId);
  }

  const placements = await client
    .update(node)
    .set({ pendingReview: "UPDATED" })
    .where(
      andAll(
        eq(node.documentId, params.documentId),
        eq(node.spaceType, "DATAROOM"),
        eq(node.nodeType, "DOCUMENT"),
        isNull(node.pendingReview),
      ),
    )
    .returning({ id: node.id, dataRoomId: node.dataRoomId });
  const byRoom = new Map<string, string[]>();
  for (const p of placements) {
    if (!p.dataRoomId) continue;
    byRoom.set(p.dataRoomId, [...(byRoom.get(p.dataRoomId) ?? []), p.id]);
  }
  for (const [dataRoomId, nodeIds] of [...byRoom].sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  )) {
    const ctx = await loadDataroomLinkSyncContext(client, dataRoomId);
    if (!ctx || ctx.links.length === 0) continue;
    await insertNodePermissionRows(
      client,
      ctx.links.map((link) => ({
        ownerType: "LINK" as const,
        linkId: link.id,
        nodeIds,
        ...DENIED_ITEM_PERMISSIONS,
        pendingReview: true,
      })),
    );
  }
}
