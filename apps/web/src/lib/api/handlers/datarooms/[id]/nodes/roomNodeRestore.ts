import {
  resolveRestoreNames,
  restoreNode,
} from "@/features/content/server/nodes/service";
import { reactivatePlacedDocs } from "@/features/datarooms/server/access/roomOnlyDocs";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import {
  auditDocsRestored,
  auditFoldersRestored,
  auditSectionsRestored,
} from "@/lib/audit/dataroomAdminAudit";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db, eq } from "@hvelv/db";

import type { ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { andAll } from "@/lib/db/sqlPredicates";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";
import { buildNodeDispatch } from "@/lib/webhooks/objectDispatch";

import {
  assertRoomWritable,
  auditActor,
  collectRoomSubtreeDocIds,
  loadRoomNode,
  mapServiceError,
  paramId,
  resolveBearerRoomNode,
  type RoomNodeArgs,
  type RoomNodeOptions,
} from "./roomNodeShared";

async function restoreRoomNodeResourceCore(
  _request: NextRequest,
  context: RoomNodeArgs,
  params: RoomNodeOptions,
) {
  assertRoomWritable(context);
  const dataRoomId = paramId(params, "id");
  const nodeId = paramId(params, "nodeId");
  const row = await loadRoomNode(nodeId, dataRoomId, context.organizationId);
  if (!row || row.status !== "trashed") {
    throw new ApiError({
      code: "not_found",
      message: "Trashed node not found",
    });
  }

  const scope = {
    spaceType: "DATAROOM" as const,
    dataRoomId,
    organizationId: context.organizationId,
  };

  // Fail closed when original parent is gone (parity with restoreRoomFolders).
  const restoreParentId = row.originalParentId ?? null;
  if (restoreParentId) {
    const parent = await db.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, restoreParentId),
            eq(t.dataRoomId, dataRoomId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.status, "active"),
          ),
      },
    });
    if (!parent) {
      throw new ApiError({
        code: "conflict",
        message:
          "Cannot restore: the original location has been deleted. Permanently delete instead.",
      });
    }
  }

  let roomRestoreDispatch: Dispatch | null = null;
  try {
    await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataRoomId, context.organizationId);
      await resolveRestoreNames(tx, scope, [nodeId]);
      await restoreNode(tx, { nodeId, actorId: context.userId });
      const docIds =
        row.nodeType === "FOLDER" || row.nodeType === "SECTION"
          ? await collectRoomSubtreeDocIds(dataRoomId, [nodeId], tx)
          : row.documentId
            ? [row.documentId]
            : [];
      await reactivatePlacedDocs(context.organizationId, docIds, tx);
      roomRestoreDispatch = await buildNodeDispatch(tx, {
        organizationId: context.organizationId,
        nodeId,
        action: "restored",
        userId: context.userId,
      });
    });
  } catch (error) {
    mapServiceError(error);
  }

  enqueueWebhooks(context.organizationId, roomRestoreDispatch);

  if (row.nodeType === "FOLDER") {
    auditFoldersRestored({
      organizationId: context.organizationId,
      dataRoomId,
      user: auditActor(context),
      folders: [{ id: row.id, name: row.name }],
    });
  } else if (row.nodeType === "SECTION") {
    auditSectionsRestored({
      organizationId: context.organizationId,
      dataRoomId,
      user: auditActor(context),
      sections: [{ id: row.id, name: row.name }],
    });
  } else if (row.documentId) {
    auditDocsRestored({
      organizationId: context.organizationId,
      dataRoomId,
      user: auditActor(context),
      documents: [{ id: row.documentId, name: row.name }],
    });
  }

  const updated = await loadRoomNode(
    nodeId,
    dataRoomId,
    context.organizationId,
  );
  if (!updated) {
    throw new ApiError({ code: "not_found", message: "Node not found" });
  }
  return {
    id: updated.id,
    name: updated.name,
    parent_id: updated.parentId,
    dataroom_id: dataRoomId,
    node_type: updated.nodeType,
    document_id: updated.documentId,
  };
}

export async function restoreRoomNodeResourceV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const { dataroomId, args } = await resolveBearerRoomNode(context, params);
  return NextResponse.json({
    data: await restoreRoomNodeResourceCore(request, args, {
      id: dataroomId,
      nodeId: routeParam(params, "nodeId"),
    }),
  });
}
