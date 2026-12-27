import { versionBreakdown } from "@/features/analytics/server/versions/versionBreakdown";
import { parseVersionNumbers } from "@/features/analytics/server/versions/viewParams";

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
import { validateDocumentVersions } from "@/lib/api/handlers/documents/documentRouteValidation";
import {
  parseBreakdownRequest,
  type VersionBreakdownRouteParams,
  type VersionScopeArgs,
} from "@/lib/api/handlers/documents/versionBreakdownRequest";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

async function getVersionBreakdownCore(
  request: NextRequest,
  context: VersionScopeArgs,
  params: VersionBreakdownRouteParams,
) {
  const { documentId, versionNumber, searchParams, since, until } =
    await parseBreakdownRequest(request, context, params);

  await validateDocumentVersions(
    documentId,
    context.organizationId,
    parseVersionNumbers(searchParams, versionNumber),
  );

  return versionBreakdown({
    dbClient: db,
    organizationId: context.organizationId,
    documentId,
    versionNumber,
    searchParams,
    since,
    until,
  });
}

export async function getVersionBreakdownV1(
  request: NextRequest,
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
    data: await getVersionBreakdownCore(
      request,
      {
        organizationId: context.organizationId,
        organizationTimezone: context.organization.timezone,
        actor,
      },
      {
        documentId,
        versionNumber: routeParam(params, "versionNumber"),
      },
    ),
  });
}
