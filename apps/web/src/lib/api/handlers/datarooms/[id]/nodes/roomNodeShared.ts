import { z } from "zod";

import { NodeNameConflictError } from "@/features/content/server/nodes/service";
import { scopedDescendantIds } from "@/features/content/server/nodes/service/helpers/queries";
import { type RoomRecord } from "@/features/content/server/queries/rooms/room";

import "server-only";

import { db, eq, inArray, type DbOrTx } from "@hvelv/db";
import { nodePatchFields } from "@hvelv/shared/api/schemas/folders";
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
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { andAll } from "@/lib/db/sqlPredicates";

export function paramId(params: RouteParams, key: string): string {
  return routeParam(params, key);
}

export interface RoomNodeArgs {
  organizationId: OrganizationId;
  userId: UserId;
  userEmail: string;
  dataroom: RoomRecord;
}

export async function resolveBearerRoomNode(
  context: ApiKeyContext,
  params: RouteParams,
): Promise<{ dataroomId: string; args: RoomNodeArgs }> {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const dataroomId = routeParam(params, "id");
  const dataroom = await resolveRoomForApiActor(actor, dataroomId);
  return {
    dataroomId,
    args: {
      organizationId: context.organizationId,
      userId: asUserId(actor.userId),
      userEmail: context.userEmail,
      dataroom,
    },
  };
}

export function auditActor(context: { userId: UserId; userEmail: string }) {
  return {
    id: context.userId,
    email: context.userEmail,
    name: context.userEmail,
  };
}

export function assertRoomWritable(context: {
  dataroom: { isArchived: boolean };
}) {
  if (context.dataroom.isArchived) {
    throw new ApiError({
      code: "conflict",
      message: "This data room is archived and cannot be modified",
    });
  }
}

export async function loadRoomNode(
  nodeId: string,
  dataRoomId: string,
  organizationId: string,
) {
  return db.query.node.findFirst({
    columns: {
      id: true,
      name: true,
      parentId: true,
      nodeType: true,
      spaceType: true,
      documentId: true,
      status: true,
      dataRoomId: true,
      originalParentId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, nodeId),
          eq(t.dataRoomId, dataRoomId),
          eq(t.organizationId, organizationId),
          eq(t.spaceType, "DATAROOM"),
        ),
    },
  });
}

export async function collectRoomSubtreeDocIds(
  dataRoomId: string,
  rootIds: string[],
  dbOrTx: DbOrTx = db,
): Promise<string[]> {
  if (rootIds.length === 0) return [];
  const descendantIds = await scopedDescendantIds(
    dbOrTx,
    { space: "DATAROOM", dataRoomId },
    rootIds,
  );
  if (descendantIds.length === 0) return [];
  const rows = await dbOrTx.query.node.findMany({
    columns: { documentId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.dataRoomId, dataRoomId),
          eq(t.nodeType, "DOCUMENT"),
          inArray(t.id, descendantIds),
        ),
    },
  });
  return [
    ...new Set(
      rows.map((r) => r.documentId).filter((id): id is string => Boolean(id)),
    ),
  ];
}

/** Name clashes surface as 409; typed node errors already carry their code. */
export function mapServiceError(error: unknown): never {
  if (error instanceof NodeNameConflictError) {
    throw new ApiError({ code: "conflict", message: error.message });
  }
  throw error;
}

export type { RouteParams };

export type RoomNodesOptions = RouteParams & { id: string };

export type RoomNodeOptions = RouteParams & { id: string; nodeId: string };

export const patchNodeSchema = z
  .object({ ...nodePatchFields })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.parent_id !== undefined ||
      data.parentId !== undefined ||
      data.folder_id !== undefined ||
      data.folderId !== undefined,
    { error: "No fields to update" },
  );

export const rebalanceSchema = z.object({
  parent_id: z.string().nullable().optional(),
  parentId: z.string().nullable().optional(),
  parentFolderId: z.string().nullable().optional(),
  active_node_id: z.string().min(1).optional(),
  activeNodeId: z.string().min(1).optional(),
  over_node_id: z.string().min(1).optional(),
  overNodeId: z.string().min(1).optional(),
});
