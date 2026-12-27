import { db, type MemberRole } from "@hvelv/db";

import { addDataroomDocsCore } from "@/features/datarooms/server/rooms/dataroomCrud";
import {
  auditDocsAdded,
  auditDocsRestored,
} from "@/lib/audit/dataroomAdminAudit";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { addDataroomDocumentsSchema } from "@hvelv/shared/api/schemas/v1-writes";
import {
  asUserId,
  type OrganizationId,
  type UserId,
} from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { countDocumentPlacements } from "@/features/billing/server/assertPlanLimit";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { ApiError } from "@/lib/api/errors";
import {
  pickParentIdFromBody,
  resolveRootishParentId,
} from "@/lib/api/placementParams";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";

export async function getRoomDocumentCountV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const dataroomId = routeParam(params, "id");
  await resolveRoomForApiActor(actor, dataroomId);
  const count = await countDocumentPlacements(db, context.organizationId, {
    kind: "dataroom",
    dataRoomId: dataroomId,
  });
  return NextResponse.json({ data: { count } });
}

export interface RoomDocsArgs {
  organizationId: OrganizationId;
  userId: UserId;
  userEmail: string;
  role: MemberRole;
}

async function addDataroomDocumentsCore(
  request: NextRequest,
  context: RoomDocsArgs,
  dataroomId: string,
): Promise<{ status: 200 | 201; body: unknown }> {
  const body = await readJsonBody(request);
  const data = addDataroomDocumentsSchema.parse(body);

  const fromBodyParent = pickParentIdFromBody(body);
  const folderId = resolveRootishParentId(
    fromBodyParent !== undefined ? fromBodyParent : data.folder_id,
  );

  const result = await addDataroomDocsCore({
    organizationId: context.organizationId,
    dataRoomId: dataroomId,
    documentIds: data.document_ids,
    folderId,
    actor: {
      id: context.userId,
      name: null,
      email: context.userEmail,
      scope: contentScopeForRole(context.role),
    },
  });

  if (!result.ok) {
    switch (result.error) {
      case "dataroom_not_found":
        throw new ApiError({
          code: "not_found",
          message: "Dataroom not found",
        });
      case "folder_not_found":
        throw new ApiError({
          code: "not_found",
          message: "Folder not found in dataroom",
        });
      case "archived":
        throw new ApiError({
          code: "conflict",
          message: "This data room is archived and cannot be modified",
        });
      case "noop":
        return {
          status: 200,
          body: {
            added: 0,
            data_room_id: dataroomId,
            document_ids: [],
          },
        };
      case "conflict":
      case "document_not_found":
      case "failed":
      case "forbidden":
      case "not_found":
      default:
        throw new ApiError({
          code: "bad_request",
          message: "One or more documents were not found in this organization",
        });
    }
  }

  const { addedDocuments, restoredDocuments, processedDocuments, folderName } =
    result.data;

  const user = {
    id: context.userId,
    name: null,
    email: context.userEmail,
  };

  if (addedDocuments.length > 0) {
    auditDocsAdded({
      organizationId: context.organizationId,
      dataRoomId: dataroomId,
      user,
      documents: addedDocuments.map((doc) => ({
        id: doc.id,
        name: doc.name,
        folderName,
      })),
    });
  }

  if (restoredDocuments.length > 0) {
    auditDocsRestored({
      organizationId: context.organizationId,
      dataRoomId: dataroomId,
      user,
      documents: restoredDocuments.map((doc) => ({
        id: doc.id,
        name: doc.name,
      })),
    });
  }

  return {
    status: 201,
    body: {
      added: processedDocuments.length,
      data_room_id: dataroomId,
      document_ids: processedDocuments.map((doc) => doc.id),
    },
  };
}

export async function addDataroomDocumentsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const dataroomId = routeParam(params, "id");
  await resolveRoomForApiActor(actor, dataroomId);
  const { status, body } = await addDataroomDocumentsCore(
    request,
    {
      organizationId: context.organizationId,
      userId: asUserId(actor.userId),
      userEmail: context.userEmail,
      role: actor.role,
    },
    dataroomId,
  );
  return NextResponse.json({ data: body }, { status });
}
