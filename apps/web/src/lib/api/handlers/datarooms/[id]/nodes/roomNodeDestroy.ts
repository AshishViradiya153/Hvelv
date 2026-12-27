import {
  agreementDeleteError,
  withAgreementAcceptanceFlags,
} from "@/features/agreements/server/agreementGuard";
import { lockNodeParents } from "@/features/content/server/nodes/ordering";
import {
  lockNodesForUpdate,
  lockSubtreeFolders,
  permanentDeleteNode,
  permanentDeleteNodesTx,
} from "@/features/content/server/nodes/service";
import { scopedDescendantIds } from "@/features/content/server/nodes/service/helpers/queries";
import { roomDocumentsById } from "@/features/datarooms/server/access/roomDocuments";
import { purgeOrphanRoomDocs } from "@/features/datarooms/server/access/roomOnlyDocs";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import {
  auditDocsPurged,
  auditFoldersPurged,
  auditSectionsPurged,
} from "@/lib/audit/dataroomAdminAudit";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db, eq, inArray } from "@hvelv/db";

import type { ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { andAll } from "@/lib/db/sqlPredicates";
import { buildDestroyDispatch } from "@/lib/webhooks/objectDispatch";

import {
  assertRoomWritable,
  auditActor,
  collectRoomSubtreeDocIds,
  loadRoomNode,
  paramId,
  resolveBearerRoomNode,
  type RoomNodeArgs,
  type RoomNodeOptions,
} from "./roomNodeShared";

/** Admin/owner only (wired at route). */
async function destroyRoomNodeResourceCore(
  _request: NextRequest,
  context: RoomNodeArgs,
  params: RoomNodeOptions,
) {
  assertRoomWritable(context);
  const dataRoomId = paramId(params, "id");
  const nodeId = paramId(params, "nodeId");
  const row = await loadRoomNode(nodeId, dataRoomId, context.organizationId);
  if (!row) {
    throw new ApiError({
      code: "not_found",
      message: "Node not found",
    });
  }

  // SECTION falls through to the folder purge flow below (agreement check,
  // active-subtree conflict, orphan purge) instead of a bare cascade delete.
  if (row.nodeType !== "SECTION" && row.status !== "trashed") {
    throw new ApiError({
      code: "not_found",
      message: "Trashed node not found",
    });
  }

  // Refuse to vaporize a freshly uploaded file that raced into the trashed subtree.
  if (row.nodeType === "FOLDER" || row.nodeType === "SECTION") {
    const subtreeIds = await scopedDescendantIds(
      db,
      { space: "DATAROOM", dataRoomId },
      [nodeId],
    );
    if (subtreeIds.length > 0) {
      const activeInSubtree = await db.query.node.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.organizationId, context.organizationId),
              eq(t.spaceType, "DATAROOM"),
              eq(t.dataRoomId, dataRoomId),
              eq(t.nodeType, "DOCUMENT"),
              eq(t.status, "active"),
              inArray(t.parentId, subtreeIds),
            ),
        },
      });
      if (activeInSubtree) {
        throw new ApiError({
          code: "conflict",
          message:
            row.nodeType === "SECTION"
              ? "This section contains active files. Trash them again and retry."
              : "This folder contains active files. Trash them again and retry.",
        });
      }
    }
  }

  const cascadeDocIds =
    row.nodeType === "FOLDER" || row.nodeType === "SECTION"
      ? await collectRoomSubtreeDocIds(dataRoomId, [nodeId])
      : row.documentId
        ? [row.documentId]
        : [];

  if (cascadeDocIds.length > 0) {
    const docs = await roomDocumentsById({
      organizationId: context.organizationId,
      documentIds: cascadeDocIds,
    });
    const blocked = agreementDeleteError(
      await withAgreementAcceptanceFlags(db, docs),
    );
    if (blocked) {
      throw new ApiError({ code: "bad_request", message: blocked });
    }
  }

  // Delete doomed in-subtree placements first, then the root; purge last so the
  // notExists(node) guard inside purge is honest. (Subtree recomputed in-tx.)
  const destroyDispatches: Array<
    Awaited<ReturnType<typeof buildDestroyDispatch>>
  > = [];
  await db.transaction(async (tx) => {
    await lockWritableRoomTx(tx, dataRoomId, context.organizationId);
    // Re-run the agreement guard under lock: an acceptance landing between
    // the pre-tx check and here must still block with the precise error,
    // not a raw FK failure at delete time.
    if (cascadeDocIds.length > 0) {
      const docsTx = await tx.query.document.findMany({
        columns: { id: true, name: true, isAgreement: true, isArchived: true },
        where: {
          id: { in: cascadeDocIds },
          organizationId: context.organizationId,
        },
      });
      const blockedTx = agreementDeleteError(
        await withAgreementAcceptanceFlags(tx, docsTx),
      );
      if (blockedTx) {
        throw new ApiError({ code: "bad_request", message: blockedTx });
      }
    }
    if (row.nodeType === "FOLDER" || row.nodeType === "SECTION") {
      // Lock the subtree, recompute it in-tx, and re-run the active check
      // so a concurrent restore/upload cannot be cascade-deleted from the
      // pre-tx snapshot. Root locked status must match the snapshot.
      const subtreeTx = await scopedDescendantIds(
        tx,
        { space: "DATAROOM", dataRoomId },
        [nodeId],
      );
      // Canonical lock order: parent advisories before subtree row locks.
      await lockNodeParents(
        tx,
        {
          spaceType: "DATAROOM",
          dataRoomId,
          organizationId: context.organizationId,
        },
        [row.parentId ?? null, ...subtreeTx],
      );
      await lockSubtreeFolders(tx, nodeId);
      const rootLocked = await lockNodesForUpdate(tx, [nodeId]);
      if (rootLocked.get(nodeId) !== row.status) {
        throw new ApiError({
          code: "conflict",
          message: "This item changed. Refresh and try again.",
        });
      }
      const activeInSubtreeTx = await tx.query.node.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.organizationId, context.organizationId),
              eq(t.spaceType, "DATAROOM"),
              eq(t.dataRoomId, dataRoomId),
              eq(t.nodeType, "DOCUMENT"),
              eq(t.status, "active"),
              inArray(t.parentId, subtreeTx),
            ),
        },
      });
      if (activeInSubtreeTx) {
        throw new ApiError({
          code: "conflict",
          message:
            row.nodeType === "SECTION"
              ? "This section contains active files. Trash them again and retry."
              : "This folder contains active files. Trash them again and retry.",
        });
      }
      const doomedNodes = await tx.query.node.findMany({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.dataRoomId, dataRoomId),
              eq(t.nodeType, "DOCUMENT"),
              eq(t.status, "trashed"),
              inArray(t.documentId, cascadeDocIds),
              inArray(t.parentId, subtreeTx),
            ),
        },
      });
      const docLocked = await lockNodesForUpdate(
        tx,
        doomedNodes.map((n) => n.id),
      );
      for (const n of doomedNodes) {
        if (docLocked.get(n.id) !== "trashed") {
          throw new ApiError({
            code: "conflict",
            message: "This item changed. Refresh and try again.",
          });
        }
      }
      // One batched delete for the whole doomed set instead of a
      // findFirst + advisory lock + recursive DELETE per node.
      destroyDispatches.push(
        ...(await permanentDeleteNodesTx(tx, {
          organizationId: context.organizationId,
          nodeIds: doomedNodes.map((n) => n.id),
          scope: {
            spaceType: "DATAROOM",
            dataRoomId,
            organizationId: context.organizationId,
          },
          userId: context.userId,
        })),
      );
    }
    if (row.nodeType !== "FOLDER" && row.nodeType !== "SECTION") {
      // Single-document destroy: locked status must still be trashed
      // (a concurrent restore aborts instead of being purged).
      const rootLocked = await lockNodesForUpdate(tx, [nodeId]);
      if (rootLocked.get(nodeId) !== "trashed") {
        throw new ApiError({
          code: "conflict",
          message: "This item changed. Refresh and try again.",
        });
      }
    }
    const rootDispatch = await buildDestroyDispatch(tx, {
      organizationId: context.organizationId,
      nodeId,
      userId: context.userId,
    });
    await permanentDeleteNode(tx, { nodeId });
    if (rootDispatch) destroyDispatches.push(rootDispatch);
  });

  if (cascadeDocIds.length > 0) {
    await purgeOrphanRoomDocs({
      organizationId: context.organizationId,
      dataRoomId,
      documentIds: cascadeDocIds,
    });
  }

  if (row.nodeType === "FOLDER") {
    auditFoldersPurged({
      organizationId: context.organizationId,
      dataRoomId,
      user: auditActor(context),
      folders: [{ id: row.id, name: row.name }],
    });
  } else if (row.nodeType === "SECTION") {
    auditSectionsPurged({
      organizationId: context.organizationId,
      dataRoomId,
      user: auditActor(context),
      sections: [{ id: row.id, name: row.name }],
    });
  } else if (row.documentId) {
    auditDocsPurged({
      organizationId: context.organizationId,
      dataRoomId,
      user: auditActor(context),
      documents: [{ id: row.documentId, name: row.name }],
    });
  }

  return { id: nodeId, destroyed: true };
}

export async function destroyRoomNodeResourceV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const { dataroomId, args } = await resolveBearerRoomNode(context, params);
  return NextResponse.json({
    data: await destroyRoomNodeResourceCore(request, args, {
      id: dataroomId,
      nodeId: routeParam(params, "nodeId"),
    }),
  });
}
