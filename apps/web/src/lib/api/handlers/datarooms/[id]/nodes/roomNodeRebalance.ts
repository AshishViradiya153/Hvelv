import { reorderNode } from "@/features/content/server/nodes/service";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { auditContentReordered } from "@/lib/audit/dataroomAdminAudit";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db, eq } from "@hvelv/db";

import type { ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import { resolveRootishParentId } from "@/lib/api/placementParams";
import type { RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";
import { andAll } from "@/lib/db/sqlPredicates";

import {
  assertRoomWritable,
  auditActor,
  loadRoomNode,
  mapServiceError,
  paramId,
  rebalanceSchema,
  resolveBearerRoomNode,
  type RoomNodeArgs,
  type RoomNodesOptions,
} from "./roomNodeShared";

async function rebalanceRoomNodesCore(
  request: NextRequest,
  context: RoomNodeArgs,
  params: RoomNodesOptions,
) {
  assertRoomWritable(context);
  const dataRoomId = paramId(params, "id");
  const body = await readJsonBody(request);
  const data = rebalanceSchema.parse(body);

  const activeNodeId = data.activeNodeId ?? data.active_node_id;
  const overNodeId = data.overNodeId ?? data.over_node_id;
  if (!activeNodeId || !overNodeId) {
    throw new ApiError({
      code: "bad_request",
      message: "activeNodeId and overNodeId are required",
    });
  }
  if (activeNodeId === overNodeId) {
    return { ok: true };
  }

  const parentFolderId = resolveRootishParentId(
    data.parentFolderId !== undefined
      ? data.parentFolderId
      : data.parentId !== undefined
        ? data.parentId
        : data.parent_id,
  );

  if (parentFolderId) {
    const parent = await db.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, parentFolderId),
            eq(t.dataRoomId, dataRoomId),
            eq(t.organizationId, context.organizationId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
    });
    if (!parent) {
      throw new ApiError({
        code: "not_found",
        message: "Folder not found in this dataroom",
      });
    }
  }

  const scope = {
    spaceType: "DATAROOM" as const,
    dataRoomId,
    organizationId: context.organizationId,
  };

  try {
    await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataRoomId, context.organizationId);
      await reorderNode(tx, {
        scope,
        parentId: parentFolderId,
        activeNodeId,
        overNodeId,
      });
    });
  } catch (error) {
    mapServiceError(error);
  }

  const active = await loadRoomNode(
    activeNodeId,
    dataRoomId,
    context.organizationId,
  );
  if (active) {
    auditContentReordered({
      organizationId: context.organizationId,
      dataRoomId,
      user: auditActor(context),
      node: {
        id: active.id,
        name: active.name,
        nodeType: active.nodeType,
      },
      overNodeId,
    });
  }

  return { ok: true };
}

export async function rebalanceRoomNodesV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const { dataroomId, args } = await resolveBearerRoomNode(context, params);
  return NextResponse.json({
    data: await rebalanceRoomNodesCore(request, args, { id: dataroomId }),
  });
}
