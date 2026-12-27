import { createDataroomFolderCore } from "@/features/folders/server/dataroomFolderCrud";
import {
  auditFoldersCreated,
  auditSectionsCreated,
} from "@/lib/audit/dataroomAdminAudit";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { createDataroomFolderSchema } from "@hvelv/shared/api/schemas/v1-writes";
import { asUserId } from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import {
  ApiError,
  throwFolderCreateError,
  throwSectionCreateError,
} from "@/lib/api/errors";
import {
  pickInsertPlacement,
  pickParentIdFromBody,
  resolveRootishParentId,
} from "@/lib/api/placementParams";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

import {
  assertRoomWritable,
  auditActor,
  paramId,
  type RoomNodeArgs,
  type RoomNodesOptions,
} from "./roomNodeShared";

async function createRoomNodeResourceCore(
  request: NextRequest,
  context: RoomNodeArgs,
  params: RoomNodesOptions,
): Promise<{ status: 201; body: unknown }> {
  assertRoomWritable(context);
  const dataRoomId = paramId(params, "id");
  const body = await readJsonBody(request);
  const data = createDataroomFolderSchema.parse(body);
  const parentId = resolveRootishParentId(
    (() => {
      const fromBody = pickParentIdFromBody(body);
      return fromBody !== undefined ? fromBody : data.parent_id;
    })(),
  );
  const nodeType = data.node_type ?? data.nodeType ?? "FOLDER";
  const { beforeNodeId, afterNodeId, intoSectionId } =
    pickInsertPlacement(data);

  if (nodeType === "SECTION") {
    const { createSection } =
      await import("@/features/content/server/nodes/service/helpers/createSection");
    const result = await createSection({
      scope: {
        spaceType: "DATAROOM",
        dataRoomId,
        organizationId: context.organizationId,
      },
      parentId,
      name: data.name,
      actorId: context.userId,
      beforeNodeId,
      afterNodeId,
      dedupe: "auto-rename",
    });
    if (!result.ok) throwSectionCreateError(result.error);
    auditSectionsCreated({
      organizationId: context.organizationId,
      dataRoomId,
      user: auditActor(context),
      sections: [{ id: result.data.id, name: result.data.name }],
    });
    return {
      status: 201,
      body: {
        id: result.data.id,
        name: result.data.name,
        parent_id: result.data.parentId,
        dataroom_id: dataRoomId,
        node_type: "SECTION",
        created_at: (result.data.createdAt ?? new Date()).toISOString(),
        updated_at: (result.data.updatedAt ?? new Date()).toISOString(),
      },
    };
  }

  // Folder creation requires a name; the schema above only guarantees at
  // least one of name/parent_id/parentId (move-only patches hit this route).
  if (data.name === undefined) {
    throw new ApiError({ code: "bad_request", message: "Name is required" });
  }

  const result = await createDataroomFolderCore({
    dataRoomId,
    organizationId: context.organizationId,
    ownerId: context.userId,
    userId: context.userId,
    name: data.name,
    parentId,
    dedupe: "reject",
    beforeNodeId,
    afterNodeId,
    intoSectionId,
  });

  if (!result.ok) throwFolderCreateError(result.error);

  enqueueWebhooks(context.organizationId, result.data.dispatch);

  const { folder: created } = result.data;
  auditFoldersCreated({
    organizationId: context.organizationId,
    dataRoomId,
    user: auditActor(context),
    folders: [
      {
        id: created.id,
        name: created.name,
        parentFolderName: null,
      },
    ],
  });
  return {
    status: 201,
    body: {
      id: created.id,
      name: created.name,
      parent_id: created.parentId,
      dataroom_id: created.dataRoomId,
      node_type: "FOLDER",
      created_at: (created.createdAt ?? new Date()).toISOString(),
      updated_at: (created.updatedAt ?? new Date()).toISOString(),
    },
  };
}

export async function createRoomNodeResourceV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const dataroomId = routeParam(params, "id");
  const dataroom = await resolveRoomForApiActor(actor, dataroomId);
  const { status, body } = await createRoomNodeResourceCore(
    request,
    {
      organizationId: context.organizationId,
      userId: asUserId(actor.userId),
      userEmail: context.userEmail,
      dataroom,
    },
    { id: dataroomId },
  );
  return NextResponse.json({ data: body }, { status });
}
