import { parseAnalyticsDateRange } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { parseOptionalVersionNumbers } from "@/features/analytics/server/versions/viewParams";
import { getDocumentEngagedViewers } from "@/features/analytics/server/viewers/documentEngagement";
import {
  actorFromApiKey,
  assertOrgScoped,
  type ApiActor,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import {
  assertAnalyticsScope,
  assertDocLinkScope,
} from "@/lib/api/documentRoomScope.ts";

import "server-only";

import { NextRequest } from "next/server";

import { db } from "@hvelv/db";
import { asUserId, type OrganizationId } from "@hvelv/shared/lib/ids";

import { cachedAnalyticsResponse } from "@/lib/api/clientCache";
import { resolveDocumentForAccess } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { validateDocumentVersions } from "@/lib/api/handlers/documents/documentRouteValidation";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { tzFromParams } from "@/lib/localization/apiTz";
import { singleflight } from "@/lib/utils/async/singleflight";

interface EngagedViewersRouteParams extends RouteParams {
  documentId: string;
}

export interface EngagedViewersArgs {
  organizationId: OrganizationId;
  organizationTimezone: string | null;
  actor: ApiActor;
}

async function getEngagedViewersCore(
  request: NextRequest,
  context: EngagedViewersArgs,
  params: EngagedViewersRouteParams,
) {
  const { documentId } = params;
  const searchParams = request.nextUrl.searchParams;

  await assertAnalyticsScope({
    organizationId: context.organizationId,
    documentId,
    searchParams,
    actor: context.actor,
  });

  await assertDocLinkScope({
    organizationId: context.organizationId,
    documentId,
    searchParams,
    actor: context.actor,
  });

  const versions = parseOptionalVersionNumbers(searchParams);
  if (!versions) {
    throw new ApiError({ code: "bad_request", message: "No version selected" });
  }
  await validateDocumentVersions(documentId, context.organizationId, versions);

  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const { startDate: since, endDate: until } = parseAnalyticsDateRange(
    searchParams,
    timeZone,
    { start: "since", end: "until" },
  );

  const result = await singleflight(
    `engagedViewers:${context.organizationId}:${request.nextUrl.pathname}${request.nextUrl.search}`,
    () =>
      getDocumentEngagedViewers({
        dbClient: db,
        organizationId: context.organizationId,
        documentId,
        versions,
        searchParams,
        since: since ?? undefined,
        until: until ?? undefined,
      }),
  );

  return result;
}

export async function getEngagedViewersV1(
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
    data: await getEngagedViewersCore(
      request,
      {
        organizationId: context.organizationId,
        organizationTimezone: context.organization.timezone,
        actor,
      },
      { documentId },
    ),
  });
}
