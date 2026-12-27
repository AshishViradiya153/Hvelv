import { db, eq, notExists, sql, type MemberRole, type SQL } from "@hvelv/db";

import "server-only";

import { document, node as nodeTable } from "@hvelv/db/schema";
import {
  asUserId,
  type OrganizationId,
  type UserId,
} from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
  type ApiActor,
} from "@/features/auth/server/api-key/actor";
import type { ApiKeyContext } from "@/features/auth/server/api-key/types";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { andAll } from "@/lib/db/sqlPredicates";

export interface NodeMutationArgs {
  organizationId: OrganizationId;
  userId: UserId;
  userEmail: string;
  role: MemberRole;
  actor: ApiActor;
}

export function bearerNodeArgs(context: ApiKeyContext): NodeMutationArgs {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return {
    organizationId: context.organizationId,
    userId: asUserId(actor.userId),
    userEmail: context.userEmail,
    role: actor.role,
    actor,
  };
}

export function paramId(params: NodeRouteParams): string {
  return routeParam(params, "nodeId");
}

export async function loadOrgNode(nodeId: string, organizationId: string) {
  return db.query.node.findFirst({
    columns: {
      id: true,
      nodeType: true,
      spaceType: true,
      documentId: true,
      name: true,
      parentId: true,
      status: true,
      dataRoomId: true,
      ownerId: true,
    },
    where: {
      RAW: (t) =>
        andAll(eq(t.id, nodeId), eq(t.organizationId, organizationId)),
    },
  });
}

/** True when the document has no node placements anywhere (any space/status). */
export function notExistsAnyPlacement(organizationId: string): SQL {
  return notExists(
    db
      .select({ one: sql`1` })
      .from(nodeTable)
      .where(
        andAll(
          eq(nodeTable.documentId, document.id),
          eq(nodeTable.organizationId, organizationId),
        ),
      ),
  );
}

export type { RouteParams };

export type NodeRouteParams = RouteParams & {
  nodeId: string;
};

// Node patch contract lives in @hvelv/shared/api/schemas/folders; re-exported
// for the node/room handlers and the registry.
export { patchNodeSchema } from "@hvelv/shared/api/schemas/folders";
