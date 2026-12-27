import "server-only";

import { NextRequest } from "next/server";

import { db } from "@hvelv/db";
import {
  folderNameFieldSchema,
  updateFolderSchema,
} from "@hvelv/shared/api/schemas/v1-writes";

import { contentScopeForRole } from "@/features/auth/shared/roles";
import { assertPersonalSpace } from "@/features/billing/server/assertPlanLimit";
import {
  moveLibraryToPersonal,
  renamePersonalNodeCore,
} from "@/features/content/server/nodes/service/personalLifecycle";
import * as folders from "@/features/folders/server/folders.service";
import { ApiError } from "@/lib/api/errors";
import { toFolderJson } from "@/lib/api/handlers/folders/handlers";
import type { NodeMutationArgs } from "@/lib/api/handlers/nodes/nodesMutationShared";
import {
  bodyHasParentId,
  pickParentIdFromBody,
  resolveRootishParentId,
} from "@/lib/api/placementParams";
import type { RouteParams } from "@/lib/api/routeParams";
import {
  claimRowVersion,
  ifMatchVersion,
  VERSIONED,
} from "@/lib/api/rowVersion";
import { readJsonBody } from "@/lib/api/utils";

interface FolderRouteParams extends RouteParams {
  folderId: string;
}

export async function updateFolderCore(
  request: NextRequest,
  context: NodeMutationArgs,
  params: FolderRouteParams,
) {
  const body = await readJsonBody(request);
  const targetSpace = body["toSpace"] ?? body["targetSpace"];
  if (
    targetSpace !== undefined &&
    targetSpace !== "personal" &&
    targetSpace !== "library"
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid target space",
    });
  }
  if (targetSpace === "personal") {
    // Wrong-typed placement must 400 here, not silently move to root
    // (pickParentIdFromBody skips non-strings); the library branch is
    // covered by updateFolderSchema below.
    for (const key of ["parentId", "parent_id", "folderId", "folder_id"]) {
      if (
        key in body &&
        body[key] !== null &&
        body[key] !== undefined &&
        typeof body[key] !== "string"
      ) {
        throw new ApiError({
          code: "bad_request",
          message: "Parent id must be a string",
        });
      }
    }
    await assertPersonalSpace(context.organizationId);
    const fromBody = pickParentIdFromBody(body);
    const destParentId = resolveRootishParentId(
      fromBody !== undefined ? fromBody : undefined,
    );
    // Same name rules as the library branch (folderNameFieldSchema):
    // control chars, path separators, and oversized names never reach core.
    const renameToPersonal =
      typeof body["name"] === "string" && body["name"].trim().length > 0
        ? folderNameFieldSchema.parse(body["name"])
        : null;
    // Move + rename in one transaction: a rename failure must not strand
    // the folder in Personal (retry would 404 on the library branch).
    await db.transaction(async (tx) => {
      await claimRowVersion(
        tx,
        VERSIONED.folder,
        params.folderId,
        context.organizationId,
        ifMatchVersion(request),
      );
      await moveLibraryToPersonal(tx, {
        organizationId: context.organizationId,
        ownerId: context.userId,
        scope: contentScopeForRole(context.role),
        nodeId: params.folderId,
        parentId: destParentId ?? null,
        expectedNodeType: "FOLDER",
      });
      if (renameToPersonal !== null) {
        await renamePersonalNodeCore(tx, {
          organizationId: context.organizationId,
          ownerId: context.userId,
          nodeId: params.folderId,
          name: renameToPersonal,
        });
      }
    });
    const updated = await db.query.node.findFirst({
      columns: {
        id: true,
        name: true,
        parentId: true,
        nodeType: true,
        documentId: true,
      },
      where: { id: params.folderId, organizationId: context.organizationId },
    });
    if (!updated) {
      throw new ApiError({ code: "not_found", message: "Folder not found" });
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

  const data = updateFolderSchema.parse(body);

  let parentId: string | null | undefined;
  if (bodyHasParentId(body) || data.parent_id !== undefined) {
    const fromBody = pickParentIdFromBody(body);
    parentId = resolveRootishParentId(
      fromBody !== undefined ? fromBody : data.parent_id,
    );
  }

  const folder = await folders.updateFolder(
    context.actor,
    params.folderId,
    {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(parentId !== undefined ? { parentId } : {}),
    },
    ifMatchVersion(request),
  );
  if (!folder) {
    throw new ApiError({ code: "not_found", message: "Folder not found" });
  }

  return toFolderJson({
    ...folder,
    organizationId: context.organizationId,
  });
}

export async function trashFolderCore(
  request: NextRequest,
  context: NodeMutationArgs,
  params: FolderRouteParams,
) {
  const result = await folders.trashFolder(
    context.actor,
    params.folderId,
    ifMatchVersion(request),
  );
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Folder not found" });
  }

  return {
    id: result.id,
    deleted: true,
    trashedFolderIds: result.trashedFolderIds,
  };
}

export async function restoreFolderCore(
  _request: NextRequest,
  context: NodeMutationArgs,
  params: FolderRouteParams,
) {
  const folder = await folders.restoreFolder(context.actor, params.folderId);
  if (!folder) {
    throw new ApiError({
      code: "not_found",
      message: "Folder not found or not in trash",
    });
  }

  return toFolderJson({
    ...folder,
    organizationId: context.organizationId,
  });
}
