import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db, eq, exists, sql } from "@hvelv/db";
import { CustomFieldResponse } from "@hvelv/db/schema";

import {
  actorFromApiKey,
  assertOrgScoped,
  type ApiActor,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { loadLink } from "@/features/links/server/links.service";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { andAll } from "@/lib/db/sqlPredicates";

async function getLinkCustomFieldResponseCore(
  actor: ApiActor,
  organizationId: string,
  linkId: string,
  viewId: string,
) {
  const context = { organizationId };
  const params = { linkId, viewId };
  const link = await loadLink(actor, linkId);

  if (!link) {
    throw new ApiError({
      code: "not_found",
      message: "Link not found",
    });
  }

  const row = await db.query.View.findFirst({
    columns: {
      id: true,
      viewerName: true,
      viewerEmail: true,
      viewedAt: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, params.viewId),
          eq(t.linkId, params.linkId),
          eq(t.organizationId, context.organizationId),
          exists(
            db
              .select({ one: sql`1` })
              .from(CustomFieldResponse)
              .where(eq(CustomFieldResponse.viewId, t.id)),
          ),
        ),
    },
    with: {
      CustomFieldResponses: {
        columns: {
          id: true,
          data: true,
          createdAt: true,
        },
        limit: 1,
      },
    },
  });

  const customFieldResponse = row?.CustomFieldResponses[0];

  if (!row || !customFieldResponse) {
    throw new ApiError({
      code: "not_found",
      message: "Custom field response not found for this view",
    });
  }

  const responseList = customFieldResponse.data as
    | Array<{
        identifier: string;
        label: string;
        response: string;
      }>
    | null
    | undefined;

  return {
    viewId: row.id,
    viewerName: row.viewerName,
    viewerEmail: row.viewerEmail,
    viewedAt: row.viewedAt,
    submittedAt: customFieldResponse.createdAt,
    responses: responseList || [],
  };
}

export async function getLinkCustomFieldResponseV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json({
    data: await getLinkCustomFieldResponseCore(
      actor,
      context.organizationId,
      routeParam(params, "id"),
      routeParam(params, "viewId"),
    ),
  });
}
