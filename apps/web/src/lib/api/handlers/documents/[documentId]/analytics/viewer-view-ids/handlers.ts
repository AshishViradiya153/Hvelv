import { asUserId, type OrganizationId } from "@hvelv/shared/lib/ids";

import { parseAnalyticsDateRange } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import {
  listViewIds,
  viewIdsByEmails,
} from "@/features/analytics/server/viewers/viewerAnalytics";
import { readExcludeInternal } from "@/features/analytics/shared/versions/versionAnalyticsParams";
import { parseViewerEmails } from "@/features/analytics/shared/viewers/viewerFilterParams";
import {
  actorFromApiKey,
  assertOrgScoped,
  type ApiActor,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { readVerifiedOnly } from "@/features/content/shared/tables/params/tableParams";
import { resolveDocumentForAccess } from "@/lib/api/documentOwnership";
import { assertAnalyticsScope } from "@/lib/api/documentRoomScope.ts";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { tzFromParams } from "@/lib/localization/apiTz";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db } from "@hvelv/db";

export interface ViewerViewIdsArgs {
  organizationId: OrganizationId;
  organizationTimezone: string | null;
  actor: ApiActor;
}

async function getViewerViewIdsCore(
  request: NextRequest,
  context: ViewerViewIdsArgs,
  documentId: string,
) {
  const searchParams = request.nextUrl.searchParams;
  const { dataroomId, groupId } = await assertAnalyticsScope({
    organizationId: context.organizationId,
    documentId,
    searchParams,
    actor: context.actor,
  });
  const viewerEmails = parseViewerEmails(searchParams);
  const verifiedOnly = readVerifiedOnly(
    searchParams,
    QUERY_KEYS.documentAnalytics.verifiedOnly,
  );

  if ((!viewerEmails || viewerEmails.length === 0) && !verifiedOnly) {
    throw new ApiError({
      code: "bad_request",
      message: "viewerEmails or verifiedOnly is required",
    });
  }

  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const { startDate: since, endDate: until } = parseAnalyticsDateRange(
    searchParams,
    timeZone,
    { start: "since", end: "until" },
  );
  const excludeInternal = readExcludeInternal(searchParams);

  const scope = {
    documentId,
    organizationId: context.organizationId,
    since: since ?? undefined,
    until: until ?? undefined,
    excludeInternal,
    verifiedOnly,
    ...(dataroomId ? { dataroomId } : {}),
    ...(groupId ? { groupId } : {}),
  };

  const viewIds =
    viewerEmails && viewerEmails.length > 0
      ? await viewIdsByEmails(db, {
          ...scope,
          viewerEmails,
        })
      : await listViewIds(db, scope);

  return { viewIds };
}

export async function getViewerViewIdsV1(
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
    data: await getViewerViewIdsCore(
      request,
      {
        organizationId: context.organizationId,
        organizationTimezone: context.organization.timezone,
        actor,
      },
      documentId,
    ),
  });
}
