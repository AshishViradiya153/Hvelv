import { db, type MemberRole } from "@hvelv/db";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { safeTrimOrUndefined } from "@hvelv/shared/lib/safeTrim";

import { parseAnalyticsDateRange } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { linkClickMetrics } from "@/features/analytics/server/versions/linkClickMetrics";
import {
  actorFromApiKey,
  assertOrgScoped,
  type ApiActor,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { clientCacheHeaders } from "@/lib/api/clientCache";

import type {} from "@/lib/api/context";

import {
  asUserId,
  type OrganizationId,
  type UserId,
} from "@hvelv/shared/lib/ids";

import { resolveDocumentForAccess } from "@/lib/api/documentOwnership";
import { assertAnalyticsScope } from "@/lib/api/documentRoomScope.ts";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { tzFromParams } from "@/lib/localization/apiTz";

interface DocumentLinkClicksParams extends RouteParams {
  documentId: string;
}

/** `linkId` narrows to one share link; without it, all links to the document. */
export interface DocumentLinkClicksArgs {
  organizationId: OrganizationId;
  userId: UserId;
  role: MemberRole;
  organizationTimezone: string | null;
  actor: ApiActor;
}

async function getDocumentLinkClicksCore(
  request: NextRequest,
  context: DocumentLinkClicksArgs,
  params: DocumentLinkClicksParams,
) {
  const documentId = params.documentId;
  if (!documentId) {
    throw new ApiError({
      code: "bad_request",
      message: "Document id is required",
    });
  }

  const searchParams = request.nextUrl.searchParams;
  await assertAnalyticsScope({
    organizationId: context.organizationId,
    documentId: params.documentId,
    searchParams,
    actor: context.actor,
  });

  const linkId = safeTrimOrUndefined(searchParams.get("linkId"));
  if (linkId) {
    const link = await db.query.Link.findFirst({
      columns: { id: true, documentId: true },
      where: { id: linkId, organizationId: context.organizationId },
    });
    if (!link || link.documentId !== documentId) {
      throw new ApiError({ code: "not_found", message: "Link not found" });
    }
  }

  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const { startDate: since, endDate: until } = parseAnalyticsDateRange(
    searchParams,
    timeZone,
    { start: "since", end: "until" },
  );

  const metrics = await linkClickMetrics({
    dbClient: db,
    organizationId: context.organizationId,
    documentId,
    linkId,
    searchParams,
    since: since ?? undefined,
    until: until ?? undefined,
  });

  void request;
  return metrics;
}

export async function getDocumentLinkClicksV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const documentId = routeParam(params, "id");
  await resolveDocumentForAccess(
    {
      organizationId: context.organizationId,
      userId: asUserId(actor.userId),
      role: actor.role,
    },
    documentId,
  );
  return NextResponse.json(
    {
      data: await getDocumentLinkClicksCore(
        request,
        {
          organizationId: context.organizationId,
          userId: asUserId(actor.userId),
          role: actor.role,
          organizationTimezone: context.organization.timezone,
          actor,
        },
        { documentId },
      ),
    },
    { headers: clientCacheHeaders({ maxAgeSeconds: 60 }) },
  );
}
