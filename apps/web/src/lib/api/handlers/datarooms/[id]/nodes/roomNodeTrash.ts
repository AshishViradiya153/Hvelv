import { agreementTrashError } from "@/features/agreements/server/agreementGuard";
import {
  lockSubtreeFolders,
  trashNode,
} from "@/features/content/server/nodes/service";
import { scopedDescendantIds } from "@/features/content/server/nodes/service/helpers/queries";
import { roomDocumentsById } from "@/features/datarooms/server/access/roomDocuments";
import { trashOrphanRoomDocs } from "@/features/datarooms/server/access/roomOnlyDocs";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import {
  auditDocsTrashed,
  auditFoldersTrashed,
  auditSectionsTrashed,
} from "@/lib/audit/dataroomAdminAudit";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db } from "@hvelv/db";

import type { ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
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

async function trashRoomNodeResourceCore(
  _request: NextRequest,
  context: RoomNodeArgs,
  params: RoomNodeOptions,
) {
  assertRoomWritable(context);
  const dataRoomId = paramId(params, "id");
  const nodeId = paramId(params, "nodeId");
  const row = await loadRoomNode(nodeId, dataRoomId, context.organizationId);
  if (!row || row.status !== "active") {
    throw new ApiError({ code: "not_found", message: "Node not found" });
  }

  let roomTrashDispatch: Dispatch | null = null;
  let docIds: string[] = [];
  let subtreeIds: string[] = [];
  try {
    await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataRoomId, context.organizationId);
      await lockSubtreeFolders(tx, nodeId);
      if (row.nodeType === "FOLDER" || row.nodeType === "SECTION") {
        subtreeIds = await scopedDescendantIds(
          tx,
          { space: "DATAROOM", dataRoomId },
          [nodeId],
        );
        docIds = await collectRoomSubtreeDocIds(dataRoomId, [nodeId], tx);
      } else {
        docIds = row.documentId ? [row.documentId] : [];
      }
      if (docIds.length > 0) {
        const docs = await roomDocumentsById({
          organizationId: context.organizationId,
          documentIds: docIds,
        });
        const blocked = agreementTrashError(docs);
        if (blocked) {
          throw new ApiError({ code: "conflict", message: blocked });
        }
      }
      await trashNode(tx, { nodeId, actorId: context.userId });
      await trashOrphanRoomDocs(context.organizationId, docIds, tx);
      roomTrashDispatch = await buildNodeDispatch(tx, {
        organizationId: context.organizationId,
        nodeId,
        action: "trashed",
        userId: context.userId,
      });
    });
  } catch (error) {
    mapServiceError(error);
  }

  enqueueWebhooks(context.organizationId, roomTrashDispatch);

  if (row.nodeType === "FOLDER") {
    auditFoldersTrashed({
      organizationId: context.organizationId,
      dataRoomId,
      user: auditActor(context),
      folders: [{ id: row.id, name: row.name }],
    });
    if (docIds.length > 0) {
      const docs = await db.query.document.findMany({
        columns: { id: true, name: true },
        where: { id: { in: docIds }, organizationId: context.organizationId },
      });
      auditDocsTrashed({
        organizationId: context.organizationId,
        dataRoomId,
        user: auditActor(context),
        documents: docs,
      });
    }
  } else if (row.nodeType === "SECTION") {
    auditSectionsTrashed({
      organizationId: context.organizationId,
      dataRoomId,
      user: auditActor(context),
      sections: [{ id: row.id, name: row.name }],
    });
  } else if (row.documentId) {
    auditDocsTrashed({
      organizationId: context.organizationId,
      dataRoomId,
      user: auditActor(context),
      documents: [{ id: row.documentId, name: row.name }],
    });
  }

  return {
    id: nodeId,
    deleted: true,
    trashedFolderIds: subtreeIds,
  };
}

export async function trashRoomNodeResourceV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const { dataroomId, args } = await resolveBearerRoomNode(context, params);
  return NextResponse.json({
    data: await trashRoomNodeResourceCore(request, args, {
      id: dataroomId,
      nodeId: routeParam(params, "nodeId"),
    }),
  });
}
