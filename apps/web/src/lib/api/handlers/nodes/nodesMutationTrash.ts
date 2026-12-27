import { agreementTrashError } from "@/features/agreements/server/agreementGuard";
import {
  lockSubtreeFolders,
  trashNode,
} from "@/features/content/server/nodes/service";
import { scopedDescendantIds } from "@/features/content/server/nodes/service/helpers/queries";
import { trashPersonalNodeCore } from "@/features/content/server/nodes/service/personalLifecycle";
import { trashOrphanRoomDocs } from "@/features/datarooms/server/access/roomOnlyDocs";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";
import { buildNodeDispatch } from "@/lib/webhooks/objectDispatch";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db, eq } from "@hvelv/db";

import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import { trashFolderCore } from "@/lib/api/handlers/folders/[folderId]/handlers";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { andAll } from "@/lib/db/sqlPredicates";

import { isPersonalSpace } from "./nodesMutationCreate";
import {
  bearerNodeArgs,
  loadOrgNode,
  paramId,
  type NodeMutationArgs,
  type NodeRouteParams,
} from "./nodesMutationShared";
import { assertNodeVisible } from "./nodesMutationUpdate";

export async function trashNodeResourceCore(
  request: NextRequest,
  context: NodeMutationArgs,
  params: NodeRouteParams,
) {
  const nodeId = paramId(params);
  if (isPersonalSpace(request)) {
    let trashedFolderIds: string[] = [];
    await db.transaction(async (tx) => {
      await lockSubtreeFolders(tx, nodeId);
      trashedFolderIds = await scopedDescendantIds(
        tx,
        {
          space: "PERSONAL",
          organizationId: context.organizationId,
          ownerId: context.userId,
        },
        [nodeId],
      );
      await trashPersonalNodeCore(tx, {
        organizationId: context.organizationId,
        ownerId: context.userId,
        nodeId,
      });
    });
    return { id: nodeId, deleted: true, trashedFolderIds };
  }
  const row = await loadOrgNode(nodeId, context.organizationId);
  if (!row || row.spaceType !== "LIBRARY" || row.status !== "active") {
    throw new ApiError({ code: "not_found", message: "Node not found" });
  }
  await assertNodeVisible(context, row);

  if (row.nodeType === "FOLDER") {
    return trashFolderCore(request, context, { ...params, folderId: nodeId });
  }

  // Agreements are protected in the library and in the room: the node trash
  // path has to refuse them the same way.
  if (row.documentId) {
    const document = await db.query.document.findFirst({
      columns: { id: true, name: true, isAgreement: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, row.documentId as string),
            eq(t.organizationId, context.organizationId),
          ),
      },
    });
    if (document) {
      const blocked = agreementTrashError([document]);
      if (blocked) {
        throw new ApiError({ code: "conflict", message: blocked });
      }
    }
  }

  let dispatch: Awaited<ReturnType<typeof buildNodeDispatch>> = null;
  await db.transaction(async (tx) => {
    await trashNode(tx, {
      nodeId,
      actorId: context.userId,
    });
    if (row.documentId) {
      await trashOrphanRoomDocs(context.organizationId, [row.documentId], tx);
    }
    dispatch = await buildNodeDispatch(tx, {
      organizationId: context.organizationId,
      nodeId,
      action: "trashed",
      userId: context.userId,
    });
  });
  enqueueWebhooks(context.organizationId, dispatch);

  return { id: nodeId, deleted: true, trashedFolderIds: [] };
}

export async function trashNodeResourceV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return NextResponse.json({
    data: await trashNodeResourceCore(request, bearerNodeArgs(context), {
      nodeId: routeParam(params, "id"),
    }),
  });
}
