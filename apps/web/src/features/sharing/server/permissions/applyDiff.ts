import { defined } from "@/lib/defined";

import "server-only";

import { db, eq, inArray, type DbOrTx } from "@hvelv/db";

import {
  lockWritableRoomTx,
  roomDocumentWhere,
} from "@/features/datarooms/server";
import { activeLinkPredicate } from "@/features/sharing/server/permissions/linkLiveness";
import {
  loadGranteeNodePerms,
  resolveTargetNodeIds,
  writeNodePermissions,
  type NodePermOp,
} from "@/features/sharing/server/permissions/nodePermWrite";
import { normalizePerms } from "@/features/sharing/shared/permissions/permToggles.ts";
import { auditLinkPerms } from "@/lib/audit/dataroomAdminAudit";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { andAll } from "@/lib/db/sqlPredicates";

type Grantee =
  | {
      ownerType: "LINK";
      linkId: string;
    }
  | {
      ownerType: "GROUP";
      groupId: string;
    };
type ValidTarget = {
  documentId?: string | undefined;
  folderId?: string | undefined;
  canView: boolean;
  canDownload: boolean;
};
async function filterTargetsInTx(
  tx: DbOrTx,
  dataRoomId: string,
  targets: ValidTarget[],
): Promise<ValidTarget[]> {
  const folderIds = Array.from(
    new Set(targets.map((t) => t.folderId).filter((id): id is string => !!id)),
  );
  if (folderIds.length === 0) return targets;
  const rows = await tx.query.node.findMany({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, folderIds),
          eq(t.dataRoomId, dataRoomId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
        ),
    },
  });
  const live = new Set(rows.map((r) => r.id));
  return targets.filter((t) => !t.folderId || live.has(t.folderId));
}
export async function diffNodePermissions(
  tx: DbOrTx,
  grantee: Grantee,
  dataRoomId: string,
  targets: ValidTarget[],
): Promise<{
  ops: NodePermOp[];
  nChg: number;
  nDoc: number;
  nFolder: number;
}> {
  const txTargets = await filterTargetsInTx(tx, dataRoomId, targets);
  const nodeIdsByTarget = await resolveTargetNodeIds(tx, dataRoomId, txTargets);
  const allNodeIds = [...new Set([...nodeIdsByTarget.values()].flat())];
  const existingByNode = await loadGranteeNodePerms(tx, grantee, allNodeIds);
  const ops: NodePermOp[] = [];
  let nChg = 0;
  let nDoc = 0;
  let nFolder = 0;
  for (const perm of txTargets) {
    const key = perm.documentId
      ? `doc:${perm.documentId}`
      : `folder:${perm.folderId}`;
    const nodeIds = nodeIdsByTarget.get(key) ?? [];
    if (nodeIds.length === 0) continue;
    // Write every placement; deleting can re-inherit from an ancestor or the
    // group fallback.
    const complete = nodeIds.every((id) => {
      const row = existingByNode.get(id);
      return (
        row !== undefined &&
        row.canView === perm.canView &&
        row.canDownload === perm.canDownload
      );
    });
    if (complete) continue;

    ops.push({
      nodeIds,
      canView: perm.canView,
      canDownload: perm.canDownload,
    });
    nChg += 1;
    if (perm.documentId) nDoc += 1;
    else nFolder += 1;
  }
  return { ops, nChg, nDoc, nFolder };
}
export type LinkPermissionDiffInput = {
  linkId: string;
  permissions: Array<{
    documentId?: string | undefined;
    folderId?: string | undefined;
    canView: boolean;
    canDownload: boolean;
  }>;
};
export type LinkPermissionDiffActor = {
  id: string;
  name: string | null;
  email: string;
};
export type PermissionDiff =
  | {
      ok: true;
      data: {
        updated: number;
      };
    }
  | {
      ok: false;
      error: "not_found" | "bad_request";
      message?: string | undefined;
    };
export async function applyLinkPermissionDiff(
  organizationId: string,
  input: LinkPermissionDiffInput,
  actor: LinkPermissionDiffActor,
): Promise<PermissionDiff> {
  const link = await db.query.Link.findFirst({
    columns: {
      id: true,
      name: true,
      dataRoomId: true,
      allowDownload: true,
      audienceType: true,
      groupId: true,
    },
    where: {
      id: input.linkId,
      organizationId,
      linkType: "DATAROOM_LINK",
      RAW: (t) => activeLinkPredicate(t),
    },
  });
  if (!link?.dataRoomId) {
    return { ok: false, error: "not_found" };
  }
  const auditedLink = {
    id: link.id,
    name: link.name,
    dataRoomId: link.dataRoomId,
  };
  const permissions = input.permissions.map((perm) => {
    const normalized = normalizePerms(perm.canView, perm.canDownload);
    return { ...perm, ...normalized };
  });
  for (const perm of permissions) {
    if (!perm.documentId && !perm.folderId) {
      return { ok: false, error: "bad_request" };
    }
    if (perm.documentId && perm.folderId) {
      return { ok: false, error: "bad_request" };
    }
  }
  // Dedupe targets: identical repeats merge (idempotent retries); conflicting
  // flags for the same target are a client error, not a duplicate-PK 500.
  const uniquePermissions: typeof permissions = [];
  const seenTargets = new Map<string, (typeof permissions)[number]>();
  for (const perm of permissions) {
    const key = perm.documentId
      ? `doc:${perm.documentId}`
      : `folder:${perm.folderId}`;
    const existing = seenTargets.get(key);
    if (existing) {
      if (
        existing.canView !== perm.canView ||
        existing.canDownload !== perm.canDownload
      ) {
        return {
          ok: false,
          error: "bad_request",
          message: `Conflicting permissions for the same target: ${key}`,
        };
      }
      continue;
    }
    seenTargets.set(key, perm);
    uniquePermissions.push(perm);
  }
  const documentIds = Array.from(
    new Set(
      uniquePermissions
        .map((permission) => permission.documentId)
        .filter((id): id is string => !!id),
    ),
  );
  const folderIds = Array.from(
    new Set(
      uniquePermissions
        .map((permission) => permission.folderId)
        .filter((id): id is string => !!id),
    ),
  );
  // Both lookups below are room-scoped; without a room id they would match
  // nothing (eq(col, null)), so skip the queries instead of asserting.
  const roomId = link.dataRoomId;
  const [documents, folders] = await Promise.all([
    documentIds.length > 0 && roomId
      ? db.query.document.findMany({
          columns: { id: true },
          where: {
            RAW: (t) =>
              roomDocumentWhere(documentIds, organizationId, roomId, t),
          },
        })
      : Promise.resolve([]),
    folderIds.length && roomId
      ? db.query.node.findMany({
          columns: { id: true },
          where: {
            RAW: (t) =>
              andAll(
                inArray(t.id, folderIds),
                eq(t.dataRoomId, roomId),
                eq(t.spaceType, "DATAROOM"),
                eq(t.nodeType, "FOLDER"),
                eq(t.status, "active"),
              ),
          },
        })
      : Promise.resolve([]),
  ]);
  const validDocumentIds = new Set(documents.map((d) => d.id));
  const validFolderIds = new Set(folders.map((f) => f.id));
  const validTargets = uniquePermissions.filter((perm) =>
    perm.documentId
      ? validDocumentIds.has(perm.documentId)
      : perm.folderId
        ? validFolderIds.has(perm.folderId)
        : false,
  );
  if (validTargets.length !== uniquePermissions.length) {
    const invalidIds = uniquePermissions
      .filter((perm) =>
        perm.documentId
          ? !validDocumentIds.has(perm.documentId)
          : !validFolderIds.has(perm.folderId ?? ""),
      )
      .slice(0, 5)
      .map((perm) => perm.documentId ?? perm.folderId);
    return {
      ok: false,
      error: "bad_request",
      message: `Unknown or unavailable permission targets: ${invalidIds.join(", ")}`,
    };
  }
  const updated = await db.transaction(async (tx) => {
    if (link.dataRoomId) {
      await lockWritableRoomTx(tx, link.dataRoomId, organizationId);
    }
    await advisoryXactLock(tx, `linkperms:${input.linkId}`);
    const { ops, nChg, nDoc, nFolder } = await diffNodePermissions(
      tx,
      { ownerType: "LINK", linkId: input.linkId },
      defined(link.dataRoomId),
      validTargets,
    );
    // Runtime inheritance covers folder visibility; no write-time materialization.
    await writeNodePermissions(
      tx,
      { ownerType: "LINK", linkId: input.linkId },
      ops,
    );
    return { nChg, nDoc, nFolder };
  });
  if (updated.nChg > 0) {
    await auditLinkPerms(organizationId, actor, auditedLink, {
      changeCount: updated.nChg,
      documentCount: updated.nDoc,
      folderCount: updated.nFolder,
    });
  }
  return { ok: true, data: { updated: updated.nChg } };
}
