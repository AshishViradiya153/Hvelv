import {
  assertDocumentUploadCap,
  assertPersonalSpace,
} from "@/features/billing/server/assertPlanLimit";
import {
  NodeNameConflictError,
  resolveRestoreNames,
  restoreNode,
} from "@/features/content/server/nodes/service";
import { subtreeDocuments } from "@/features/content/server/nodes/service/helpers/subtreeDocuments";
import {
  loadOwnedPersonalNode,
  restorePersonalNodeCore,
} from "@/features/content/server/nodes/service/personalLifecycle";
import { reactivatePlacedDocs } from "@/features/datarooms/server/access/roomOnlyDocs";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";
import { buildNodeDispatch } from "@/lib/webhooks/objectDispatch";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db } from "@hvelv/db";

import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { resolveTrashedDoc } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { restoreFolderCore } from "@/lib/api/handlers/folders/[folderId]/handlers";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

import { isPersonalSpace } from "./nodesMutationCreate";
import {
  bearerNodeArgs,
  loadOrgNode,
  paramId,
  type NodeMutationArgs,
  type NodeRouteParams,
} from "./nodesMutationShared";

export async function restoreNodeResourceCore(
  request: NextRequest,
  context: NodeMutationArgs,
  params: NodeRouteParams,
) {
  const nodeId = paramId(params);
  if (isPersonalSpace(request)) {
    await assertPersonalSpace(context.organizationId);
    try {
      const subtree = await subtreeDocuments(db, {
        space: {
          spaceType: "PERSONAL",
          organizationId: context.organizationId,
          ownerId: context.userId,
        },
        rootFolderIds: [nodeId],
      });
      await db.transaction(async (tx) => {
        if (subtree.trashedPlacementIds.length > 0) {
          await assertDocumentUploadCap(
            tx,
            context.organizationId,
            { dataRoomId: null, libraryVisible: true },
            subtree.trashedPlacementIds.length,
          );
        }
        await restorePersonalNodeCore(tx, {
          organizationId: context.organizationId,
          ownerId: context.userId,
          nodeId,
        });
      });
    } catch (error) {
      if (error instanceof NodeNameConflictError) {
        throw new ApiError({ code: "conflict", message: error.message });
      }
      throw error;
    }
    const updated = await loadOwnedPersonalNode(db, {
      organizationId: context.organizationId,
      ownerId: context.userId,
      nodeId,
    });
    if (!updated) {
      throw new ApiError({ code: "not_found", message: "Node not found" });
    }
    return {
      id: updated.id,
      name: updated.name,
      parent_id: updated.parentId,
      node_type: updated.nodeType,
      document_id: updated.documentId,
      organization_id: context.organizationId,
    };
  }
  const row = await loadOrgNode(nodeId, context.organizationId);
  if (!row || row.spaceType !== "LIBRARY" || row.status !== "trashed") {
    throw new ApiError({
      code: "not_found",
      message: "Trashed node not found",
    });
  }

  // Restore visibility: DOCUMENT uses the trashed-aware resolver (the
  // active-placement gate false-negatives on trashed docs).
  if (row.nodeType === "DOCUMENT" && row.documentId) {
    await resolveTrashedDoc(context, row.documentId);
  } else if (row.nodeType === "FOLDER") {
    return restoreFolderCore(request, context, { ...params, folderId: nodeId });
  }

  try {
    let dispatch: Awaited<ReturnType<typeof buildNodeDispatch>> = null;
    await db.transaction(async (tx) => {
      // Resolve a free name first: a same-name active sibling may have appeared while this
      // document was trashed, and restoreNode would then hit the partial unique index and 500.
      await resolveRestoreNames(
        tx,
        { spaceType: "LIBRARY", organizationId: context.organizationId },
        [nodeId],
      );
      await restoreNode(tx, {
        nodeId,
        actorId: context.userId,
      });
      const docIds =
        row.nodeType === "SECTION"
          ? (
              await subtreeDocuments(tx, {
                space: {
                  spaceType: "LIBRARY",
                  organizationId: context.organizationId,
                },
                rootFolderIds: [nodeId],
              })
            ).documentIds
          : row.documentId
            ? [row.documentId]
            : [];
      if (docIds.length > 0) {
        await reactivatePlacedDocs(context.organizationId, docIds, tx);
      }
      dispatch = await buildNodeDispatch(tx, {
        organizationId: context.organizationId,
        nodeId,
        action: "restored",
        userId: context.userId,
      });
    });
    enqueueWebhooks(context.organizationId, dispatch);
  } catch (error) {
    if (error instanceof NodeNameConflictError) {
      throw new ApiError({ code: "conflict", message: error.message });
    }
    throw error;
  }

  const updated = await loadOrgNode(nodeId, context.organizationId);
  if (!updated) {
    throw new ApiError({ code: "not_found", message: "Node not found" });
  }
  return {
    id: updated.id,
    name: updated.name,
    parent_id: updated.parentId,
    node_type: updated.nodeType,
    document_id: updated.documentId,
    organization_id: context.organizationId,
  };
}

export async function restoreNodeResourceV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return NextResponse.json({
    data: await restoreNodeResourceCore(request, bearerNodeArgs(context), {
      nodeId: routeParam(params, "id"),
    }),
  });
}
