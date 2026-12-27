import { parseAnalyticsDateRange } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { listViewerOptions } from "@/features/analytics/server/viewers/viewerAnalytics";
import { readExcludeInternal } from "@/features/analytics/shared/versions/versionAnalyticsParams";
import { parseViewerEmails } from "@/features/analytics/shared/viewers/viewerFilterParams";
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

import { NextRequest, NextResponse } from "next/server";

import { db } from "@hvelv/db";
import { asUserId, type OrganizationId } from "@hvelv/shared/lib/ids";

import { resolveDocumentForAccess } from "@/lib/api/documentOwnership";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { tzFromParams } from "@/lib/localization/apiTz";

interface DocViewersRouteParams extends RouteParams {
  documentId: string;
}

export interface DocViewersArgs {
  organizationId: OrganizationId;
  organizationTimezone: string | null;
  actor: ApiActor;
}

async function getDocumentAnalyticsViewersCore(
  request: NextRequest,
  context: DocViewersArgs,
  params: DocViewersRouteParams,
) {
  const { documentId } = params;

  const searchParams = request.nextUrl.searchParams;
  const scopeRequest = {
    organizationId: context.organizationId,
    documentId: params.documentId,
    searchParams,
    actor: context.actor,
  };
  const { dataroomId, groupId } = await assertAnalyticsScope(scopeRequest);
  const linkId = await assertDocLinkScope(scopeRequest);
  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const { startDate: since, endDate: until } = parseAnalyticsDateRange(
    searchParams,
    timeZone,
    { start: "since", end: "until" },
  );
  const excludeInternal = readExcludeInternal(searchParams);

  const search = searchParams.get("search")?.trim() || undefined;
  const includeValues = parseViewerEmails(searchParams);

  const viewers = await listViewerOptions(
    db,
    {
      documentId,
      organizationId: context.organizationId,
      since: since ?? undefined,
      until: until ?? undefined,
      excludeInternal,
      ...(dataroomId ? { dataroomId } : {}),
      ...(groupId ? { groupId } : {}),
      ...(linkId ? { linkId } : {}),
    },
    {
      ...(search ? { search } : {}),
      ...(includeValues?.length ? { includeValues } : {}),
    },
  );

  return { viewers };
}

export async function getDocumentAnalyticsViewersV1(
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
    data: await getDocumentAnalyticsViewersCore(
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
