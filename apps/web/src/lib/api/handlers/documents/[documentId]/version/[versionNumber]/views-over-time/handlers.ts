import { resolveAnalyticsDateRange } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { getViewsOverTime } from "@/features/analytics/server/insights/viewsOverTime";
import { parseVersionNumbers } from "@/features/analytics/server/versions/viewParams";
import { isViewsOverTimeGranularity } from "@/features/analytics/shared/insights/viewsOverTime";
import { readExcludeInternal } from "@/features/analytics/shared/versions/versionAnalyticsParams";
import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { assertDocLinkScope } from "@/lib/api/documentRoomScope.ts";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db } from "@hvelv/db";
import { asUserId } from "@hvelv/shared/lib/ids";

import { resolveDocumentForAccess } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { validateDocumentVersions } from "@/lib/api/handlers/documents/documentRouteValidation";
import {
  parseVersionScope,
  type VersionScopeArgs,
} from "@/lib/api/handlers/documents/versionBreakdownRequest";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { tzRequiredFromParams } from "@/lib/localization/apiTz";

interface VersionViewsRouteParams extends RouteParams {
  documentId: string;
  versionNumber: string;
}

type ViewsOverTimeOptions = {
  skipValidation?: boolean | undefined;
  skipRoomScope?: boolean | undefined;
};

export async function getVersionViewsOverTimeCore(
  request: NextRequest,
  context: VersionScopeArgs,
  params: VersionViewsRouteParams,
  options: ViewsOverTimeOptions = {},
) {
  const { documentId, versionNumber, searchParams } = await parseVersionScope(
    request,
    context,
    params,
    {
      skipScope: options.skipRoomScope,
    },
  );

  // Link ownership is independent of room scope: a composite caller may skip
  // the room gate but must never skip link validation when linkId is present.
  await assertDocLinkScope({
    organizationId: context.organizationId,
    documentId,
    searchParams,
    actor: context.actor,
  });

  const versionsToValidate = parseVersionNumbers(searchParams, versionNumber);
  if (!options.skipValidation) {
    await validateDocumentVersions(
      documentId,
      context.organizationId,
      versionsToValidate,
    );
  }

  const granularityParam = searchParams.get("granularity");
  const rawGranularity =
    granularityParam === null ? "day" : granularityParam.trim();
  if (!isViewsOverTimeGranularity(rawGranularity)) {
    throw new ApiError({
      code: "bad_request",
      message: "granularity must be day, week or month",
    });
  }

  const timeZone = tzRequiredFromParams(
    searchParams,
    context.organizationTimezone,
  );
  const { startDate, endDate } = resolveAnalyticsDateRange(
    searchParams,
    timeZone,
    { start: "since", end: "until" },
  );
  if (!startDate || !endDate) {
    throw new ApiError({ code: "bad_request", message: "Invalid date range" });
  }

  const result = await getViewsOverTime({
    dbClient: db,
    organizationId: context.organizationId,
    documentId,
    versionNumbers: versionsToValidate,
    since: startDate,
    until: endDate,
    granularity: rawGranularity,
    timeZone,
    searchParams,
    excludeInternal: readExcludeInternal(searchParams),
  });

  return result;
}

export async function getVersionViewsOverTimeV1(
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
    data: await getVersionViewsOverTimeCore(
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
