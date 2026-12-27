import "server-only";

import { NextRequest } from "next/server";

import { createFolderSchema } from "@hvelv/shared/api/schemas/v1-writes";

import * as folders from "@/features/folders/server/folders.service";
import { ApiError } from "@/lib/api/errors";
import type { NodeMutationArgs } from "@/lib/api/handlers/nodes/nodesMutationShared";
import {
  pickInsertPlacement,
  pickParentIdFromBody,
  resolveRootishParentId,
} from "@/lib/api/placementParams";
import { readJsonBody } from "@/lib/api/utils";

export function toFolderJson(folder: {
  id: string;
  name: string;
  parentId: string | null;
  organizationId: string;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: folder.id,
    name: folder.name,
    parent_id: folder.parentId,
    organization_id: folder.organizationId,
    created_at: folder.createdAt.toISOString(),
    updated_at: folder.updatedAt.toISOString(),
  };
}
export async function createFolderCore(
  request: NextRequest,
  context: NodeMutationArgs,
): Promise<{ status: 201; body: ReturnType<typeof toFolderJson> }> {
  if (request.nextUrl.searchParams.get("space") === "personal") {
    throw new ApiError({
      code: "bad_request",
      message: "Personal folders are created from the dashboard",
    });
  }
  const body = await readJsonBody(request);
  const data = createFolderSchema.parse(body);
  const fromBodyParent = pickParentIdFromBody(body);
  const parentId = resolveRootishParentId(
    fromBodyParent !== undefined ? fromBodyParent : data.parent_id,
  );
  const nodeType = data.node_type ?? data.nodeType ?? "FOLDER";
  const insertRefs = pickInsertPlacement(data);
  if (nodeType === "SECTION") {
    throw new ApiError({
      code: "bad_request",
      message: "Sections are only available in datarooms",
    });
  }
  if (insertRefs.intoSectionId) {
    throw new ApiError({
      code: "bad_request",
      message: "Sections are only available in datarooms",
    });
  }
  if (!data.name) {
    throw new ApiError({ code: "bad_request", message: "Name is required" });
  }
  const folder = await folders.createFolder(context.actor, {
    name: data.name,
    parentId,
    beforeNodeId: insertRefs.beforeNodeId,
    afterNodeId: insertRefs.afterNodeId,
    intoSectionId: insertRefs.intoSectionId,
  });
  return {
    status: 201,
    body: toFolderJson({
      ...folder,
      organizationId: context.organizationId,
    }),
  };
}
