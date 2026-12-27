import { versionCoreMetrics } from "@/features/analytics/server/versions/versionCoreMetrics";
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
  type VersionScopeArgs,
} from "@/lib/api/handlers/documents/versionBreakdownRequest";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

interface VersionMetricsRouteParams extends RouteParams {
  documentId: string;
  versionNumber: string;
}

type VersionCoreMetricsOptions = {
  skipValidation?: boolean | undefined;
  skipRoomScope?: boolean | undefined;
};

export async function getVersionCoreMetricsCore(
  request: NextRequest,
  context: VersionScopeArgs,
  params: VersionMetricsRouteParams,
  options: VersionCoreMetricsOptions = {},
) {
  const { documentId, versionNumber, searchParams, since, until } =
    await parseBreakdownRequest(request, context, params, {
      skipScope: options.skipRoomScope,
    });
  const versionsToValidate = parseVersionNumbers(searchParams, versionNumber);

  if (!options.skipValidation) {
    await validateDocumentVersions(
      documentId,
      context.organizationId,
      versionsToValidate,
    );
  }

  const metrics = await versionCoreMetrics({
    dbClient: db,
    organizationId: context.organizationId,
    documentId,
    versionNumber,
    searchParams,
    since: since ?? undefined,
    until: until ?? undefined,
  });

  return metrics;
}

export async function getVersionCoreMetricsV1(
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
    data: await getVersionCoreMetricsCore(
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
