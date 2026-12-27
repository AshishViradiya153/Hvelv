import { contentScopeForRole } from "@/features/auth";
import { assertPersonalSpace } from "@/features/billing/server/assertPlanLimit";
import { NodeNameConflictError } from "@/features/content/server/nodes/service";
import {
  loadOwnedPersonalNode,
  movePersonalNodeCore,
  movePersonalToLibrary,
  renamePersonalNodeCore,
} from "@/features/content/server/nodes/service/personalLifecycle";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db } from "@hvelv/db";

import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import { createFolderCore } from "@/lib/api/handlers/folders/handlers";
import {
  bodyHasParentId,
  pickParentIdFromBody,
  resolveRootishParentId,
} from "@/lib/api/placementParams";
import type { RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";

import {
  bearerNodeArgs,
  loadOrgNode,
  patchNodeSchema,
  type NodeMutationArgs,
} from "./nodesMutationShared";

export async function createNodeResourceCore(
  request: NextRequest,
  context: NodeMutationArgs,
  _params: RouteParams,
): Promise<{ status: 201; body: unknown }> {
  return createFolderCore(request, context);
}

export function isPersonalSpace(request: NextRequest): boolean {
  return request.nextUrl.searchParams.get("space") === "personal";
}

export async function updatePersonalNodeCore(
  request: NextRequest,
  context: NodeMutationArgs,
  nodeId: string,
) {
  const row = await loadOwnedPersonalNode(db, {
    organizationId: context.organizationId,
    ownerId: context.userId,
    nodeId,
  });
  if (!row || row.nodeType === "SECTION") {
    throw new ApiError({ code: "not_found", message: "Node not found" });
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
  const fromBodyParent = wantsMove ? pickParentIdFromBody(body) : undefined;
  const newParentId = wantsMove
    ? resolveRootishParentId(
        fromBodyParent !== undefined
          ? fromBodyParent
          : (data.parent_id ?? data.parentId),
      )
    : undefined;
  if (wantsSpaceMove && targetSpace !== "library") {
    throw new ApiError({
      code: "bad_request",
      message: "Use space=personal for Personal Documents",
    });
  }
  const movesToLibrary = wantsSpaceMove;
  if (!movesToLibrary) {
    await assertPersonalSpace(context.organizationId);
  }
  try {
    await db.transaction(async (tx) => {
      if (wantsRename && data.name !== undefined) {
        await renamePersonalNodeCore(tx, {
          organizationId: context.organizationId,
          ownerId: context.userId,
          nodeId,
          name: data.name,
        });
      }
      if (movesToLibrary) {
        await movePersonalToLibrary(tx, {
          organizationId: context.organizationId,
          ownerId: context.userId,
          nodeId,
          parentId: newParentId ?? null,
          scope: contentScopeForRole(context.role),
        });
      } else if (
        newParentId !== undefined &&
        (newParentId ?? null) !== (row.parentId ?? null)
      ) {
        await movePersonalNodeCore(tx, {
          organizationId: context.organizationId,
          ownerId: context.userId,
          nodeId,
          parentId: newParentId ?? null,
        });
      }
    });
  } catch (error) {
    if (error instanceof NodeNameConflictError) {
      throw new ApiError({
        code: "conflict",
        message: "A node with this name already exists in this location",
      });
    }
    throw error;
  }
  const updated = wantsSpaceMove
    ? await loadOrgNode(nodeId, context.organizationId)
    : await loadOwnedPersonalNode(db, {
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

export async function createNodeResourceV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const { status, body } = await createNodeResourceCore(
    request,
    bearerNodeArgs(context),
    params,
  );
  return NextResponse.json({ data: body }, { status });
}
