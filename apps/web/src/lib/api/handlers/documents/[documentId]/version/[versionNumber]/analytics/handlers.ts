import { parseVersionNumbers } from "@/features/analytics/server/versions/viewParams";
import { assertDocLinkScope } from "@/lib/api/documentRoomScope.ts";

import "server-only";

import { NextRequest } from "next/server";

import { asUserId } from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { cachedAnalyticsResponse } from "@/lib/api/clientCache";
import { resolveDocumentForAccess } from "@/lib/api/documentOwnership";
import { getVersionAvgPageDurationCore } from "@/lib/api/handlers/documents/[documentId]/version/[versionNumber]/average-page-duration/handlers";
import { getVersionCoreMetricsCore } from "@/lib/api/handlers/documents/[documentId]/version/[versionNumber]/core-metrics/handlers";
import { validateDocumentVersions } from "@/lib/api/handlers/documents/documentRouteValidation";
import {
  parseBreakdownRequest,
  type VersionBreakdownRouteParams,
  type VersionScopeArgs,
} from "@/lib/api/handlers/documents/versionBreakdownRequest";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

async function getDocumentVersionAnalyticsCore(
  request: NextRequest,
  context: VersionScopeArgs,
  params: VersionBreakdownRouteParams,
) {
  const { documentId, versionNumber, searchParams } =
    await parseBreakdownRequest(request, context, params);
  await assertDocLinkScope({
    organizationId: context.organizationId,
    documentId,
    searchParams,
    actor: context.actor,
  });
  const versionsToValidate = parseVersionNumbers(searchParams, versionNumber);

  await validateDocumentVersions(
    documentId,
    context.organizationId,
    versionsToValidate,
  );

  const skipChildChecks = {
    skipValidation: true as const,
    skipRoomScope: true as const,
  };

  const [coreMetrics, pageDurationRaw] = await Promise.all([
    getVersionCoreMetricsCore(request, context, params, skipChildChecks),
    getVersionAvgPageDurationCore(request, context, params, skipChildChecks),
  ]);

  return {
    coreMetrics,
    pageDuration: pageDurationRaw.data,
  };
}

export async function getDocumentVersionAnalyticsV1(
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
  return cachedAnalyticsResponse(request, {
    data: await getDocumentVersionAnalyticsCore(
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
