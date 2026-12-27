import { resolveAnalyticsDateRange } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { getDownloadsOverTime } from "@/features/analytics/server/insights/downloadsOverTime";
import { parseVersionNumbers } from "@/features/analytics/server/versions/viewParams";
import { isViewsOverTimeGranularity } from "@/features/analytics/shared/insights/viewsOverTime";
import { readExcludeInternal } from "@/features/analytics/shared/versions/versionAnalyticsParams";
import { parseViewerEmails } from "@/features/analytics/shared/viewers/viewerFilterParams";
import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { readVerifiedOnly } from "@/features/content/shared/tables/params/tableParams";
import { assertDocLinkScope } from "@/lib/api/documentRoomScope.ts";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { asUserId } from "@hvelv/shared/lib/ids";

import { resolveDocumentForAccess } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { validateDocumentVersions } from "@/lib/api/handlers/documents/documentRouteValidation";
import {
  parseVersionScope,
  type VersionScopeArgs,
} from "@/lib/api/handlers/documents/versionBreakdownRequest";
import { routeParam } from "@/lib/api/routeParams";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { tzRequiredFromParams } from "@/lib/localization/apiTz";

interface RouteParams extends Record<string, string | string[]> {
  documentId: string;
  versionNumber: string;
}

export async function fetchDocDownloadsOverTimeCore(
  request: NextRequest,
  context: VersionScopeArgs,
  params: RouteParams,
) {
  const { documentId, versionNumber, searchParams, scope } =
    await parseVersionScope(request, context, params);
  const { dataroomId, groupId } = scope ?? {};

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
  const versionNumbers = versionsToValidate;

  const rawGranularity = (searchParams.get("granularity") ?? "day").trim();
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

  const result = await getDownloadsOverTime({
    organizationId: context.organizationId,
    documentId,
    versionNumbers,
    since: startDate,
    until: endDate,
    granularity: rawGranularity,
    timeZone,
    dataroomId,
    groupId,
    linkId: searchParams.get("linkId")?.trim() || undefined,
    verifiedOnly: readVerifiedOnly(
      searchParams,
      QUERY_KEYS.documentAnalytics.verifiedOnly,
    ),
    excludeInternal: readExcludeInternal(searchParams),
    viewerEmails: parseViewerEmails(searchParams),
  });

  return result;
}

export async function fetchDocDownloadsOverTimeV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: import("@/lib/api/routeParams").RouteParams,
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
    data: await fetchDocDownloadsOverTimeCore(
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
