import { contentScopeForRole } from "@/features/auth/shared/roles";
import { countDocumentPlacements } from "@/features/billing/server/assertPlanLimit";
import { getDocument } from "@/features/content/server/queries/documents";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db } from "@hvelv/db";
import { asUserId } from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { resolveDocumentForAccess } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import type { RoomVisibilityActor } from "@/lib/api/roomExclusion";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

export async function getOrgDocumentCountV1(
  _request: NextRequest,
  context: ApiKeyContext,
) {
  assertOrgScoped(actorFromApiKey(context));
  const count = await countDocumentPlacements(db, context.organizationId, {
    kind: "org",
  });
  return NextResponse.json({ data: { count } });
}

async function getDocumentByIdCore(
  args: {
    organizationId: string;
    userId: string;
    roomActor: RoomVisibilityActor;
  },
  documentId: string,
) {
  const detail = await getDocument({
    documentId,
    organizationId: args.organizationId,
    userId: args.userId,
    roomActor: args.roomActor,
  });
  if (!detail) {
    throw new ApiError({ code: "not_found", message: "Document not found" });
  }
  return detail;
}

export async function getDocumentByIdV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const args = {
    organizationId: context.organizationId,
    userId: asUserId(actor.userId),
    role: actor.role,
  };
  const documentId = routeParam(params, "id");
  await resolveDocumentForAccess(args, documentId);
  return NextResponse.json({
    data: await getDocumentByIdCore(
      {
        organizationId: args.organizationId,
        userId: args.userId,
        roomActor: {
          userId: actor.userId,
          scope: contentScopeForRole(actor.role),
        },
      },
      documentId,
    ),
  });
}
