import { contentScopeForRole } from "@/features/auth/shared/roles";
import { assertPersonalSpace } from "@/features/billing/server/assertPlanLimit";
import {
  moveNode,
  NodeNameConflictError,
  renameNode,
} from "@/features/content/server/nodes/service";
import { moveLibraryToPersonal } from "@/features/content/server/nodes/service/personalLifecycle";
import { syncDocName } from "@/features/content/server/nodes/syncName";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";
import { buildNodeDispatch } from "@/lib/webhooks/objectDispatch";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db } from "@hvelv/db";

import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import {
  assertDocumentAccess,
  type DocumentAccessContext,
} from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { updateFolderCore } from "@/lib/api/handlers/folders/[folderId]/handlers";
import {
  bodyHasParentId,
  pickParentIdFromBody,
  resolveRootishParentId,
} from "@/lib/api/placementParams";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";
import { withPreservedExt } from "@/lib/utils/file/fileNameParts";

import { isPersonalSpace, updatePersonalNodeCore } from "./nodesMutationCreate";
import {
  bearerNodeArgs,
  loadOrgNode,
  paramId,
  patchNodeSchema,
  type NodeMutationArgs,
  type NodeRouteParams,
} from "./nodesMutationShared";

export async function assertNodeVisible(
  context: DocumentAccessContext,
  row: {
    nodeType: string;
    documentId: string | null;
    ownerId: string | null;
  },
): Promise<void> {
  if (row.nodeType === "DOCUMENT" && row.documentId) {
    await assertDocumentAccess(context.organizationId, row.documentId, {
      userId: context.userId,
      scope: contentScopeForRole(context.role),
    });
    return;
  }
}

export async function updateNodeResourceCore(
  request: NextRequest,
  context: NodeMutationArgs,
  params: NodeRouteParams,
) {
  const nodeId = paramId(params);
  if (isPersonalSpace(request)) {
    return updatePersonalNodeCore(request, context, nodeId);
  }
  const row = await loadOrgNode(nodeId, context.organizationId);
  if (!row || row.spaceType !== "LIBRARY") {
    throw new ApiError({ code: "not_found", message: "Node not found" });
  }
  await assertNodeVisible(context, row);

  if (row.nodeType === "FOLDER") {
    return updateFolderCore(request, context, {
      ...params,
      folderId: nodeId,
    });
  }

  if (row.nodeType === "SECTION") {
    const body = await readJsonBody(request);
    const data = patchNodeSchema.parse(body);
    if (data.toSpace !== undefined || data.targetSpace !== undefined) {
      throw new ApiError({
        code: "bad_request",
        message: "Sections cannot move between Personal and Library",
      });
    }
    const wantsMove =
      bodyHasParentId(body) ||
      data.parent_id !== undefined ||
      data.parentId !== undefined;
    const wantsRename = data.name !== undefined;
    if (!wantsMove && !wantsRename) {
      throw new ApiError({
        code: "bad_request",
        message: "No fields to update",
      });
    }
    const fromBodyParent = wantsMove ? pickParentIdFromBody(body) : undefined;
    const newParentId = wantsMove
      ? resolveRootishParentId(
          fromBodyParent !== undefined
            ? fromBodyParent
            : (data.parent_id ?? data.parentId),
        )
      : undefined;
    try {
      let dispatch: Awaited<ReturnType<typeof buildNodeDispatch>> = null;
      await db.transaction(async (tx) => {
        // Same-parent "move" would reorder siblings — skip it.
        if (wantsMove && (newParentId ?? null) !== (row.parentId ?? null)) {
          await moveNode(tx, {
            nodeId,
            parentId: newParentId ?? null,
            nameMode: "reject",
          });
        }
        if (data.name !== undefined) {
          await renameNode(tx, {
            nodeId,
            name: data.name,
            overridden: false,
          });
        }
        dispatch = await buildNodeDispatch(tx, {
          organizationId: context.organizationId,
          nodeId,
          action: "updated",
          userId: context.userId,
        });
      });
      enqueueWebhooks(context.organizationId, dispatch);
    } catch (error) {
      if (error instanceof NodeNameConflictError) {
        throw new ApiError({
          code: "conflict",
          message: "A node with this name already exists in this location",
        });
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
      node_type: "SECTION",
      organization_id: context.organizationId,
    };
  }

  if (!row.documentId) {
    throw new ApiError({
      code: "bad_request",
      message: "Unsupported node type",
    });
  }

  const body = await readJsonBody(request);
  const data = patchNodeSchema.parse(body);
  const wantsMove =
    bodyHasParentId(body) ||
    data.parent_id !== undefined ||
    data.parentId !== undefined;
  const wantsRename = data.name !== undefined;
  const targetSpace = data.toSpace ?? data.targetSpace;
  const wantsSpaceMove = targetSpace !== undefined;
  if (!wantsMove && !wantsRename && !wantsSpaceMove) {
    throw new ApiError({ code: "bad_request", message: "No fields to update" });
  }

  const docRow = await db.query.document.findFirst({
    columns: { id: true, name: true },
    where: {
      id: row.documentId,
      organizationId: context.organizationId,
      status: "active",
    },
  });
  if (!docRow) {
    throw new ApiError({ code: "not_found", message: "Document not found" });
  }

  const fromBodyParent = wantsMove ? pickParentIdFromBody(body) : undefined;
  const newParentId = wantsMove
    ? resolveRootishParentId(
        fromBodyParent !== undefined
          ? fromBodyParent
          : (data.parent_id ?? data.parentId),
      )
    : undefined;
  if (wantsSpaceMove && targetSpace !== "personal") {
    throw new ApiError({
      code: "bad_request",
      message: "Use space=personal for Personal Documents",
    });
  }
  if (wantsSpaceMove) {
    await assertPersonalSpace(context.organizationId);
  }
  const finalName =
    data.name !== undefined
      ? withPreservedExt(docRow.name, data.name)
      : undefined;

  try {
    let dispatch: Awaited<ReturnType<typeof buildNodeDispatch>> = null;
    await db.transaction(async (tx) => {
      if (wantsSpaceMove) {
        await moveLibraryToPersonal(tx, {
          organizationId: context.organizationId,
          ownerId: context.userId,
          scope: contentScopeForRole(context.role),
          nodeId,
          parentId: newParentId ?? null,
        });
      } else if (
        wantsMove &&
        (newParentId ?? null) !== (row.parentId ?? null)
      ) {
        await moveNode(tx, {
          nodeId,
          parentId: newParentId ?? null,
          nameMode: "reject",
        });
      }

      await syncDocName(tx, {
        nodeId,
        documentId: docRow.id,
        documentName: docRow.name,
        organizationId: context.organizationId,
        finalName,
      });
      dispatch = await buildNodeDispatch(tx, {
        organizationId: context.organizationId,
        nodeId,
        action: "updated",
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
    node_type: "DOCUMENT",
    document_id: updated.documentId,
    organization_id: context.organizationId,
  };
}

export async function updateNodeResourceV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return NextResponse.json({
    data: await updateNodeResourceCore(request, bearerNodeArgs(context), {
      nodeId: routeParam(params, "id"),
    }),
  });
}
