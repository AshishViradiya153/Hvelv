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

async function getLinkCustomFieldResponsesCore(
  actor: ApiActor,
  organizationId: string,
  linkId: string,
) {
  const context = { organizationId };
  const link = await loadLink(actor, linkId);

  if (!link) {
    throw new ApiError({
      code: "not_found",
      message: "Link not found",
    });
  }

  const rows = await db.query.View.findMany({
    columns: {
      id: true,
      viewerName: true,
      viewerEmail: true,
      viewedAt: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.linkId, linkId),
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
    orderBy: { viewedAt: "desc" },
    // Bound the payload on busy links.
    limit: 500,
  });

  const responses = rows.map((view) => {
    const customFieldResponse = view.CustomFieldResponses[0];
    const responseList = customFieldResponse?.data as
      | Array<{
          identifier: string;
          label: string;
          response: string;
        }>
      | null
      | undefined;

    return {
      viewId: view.id,
      viewerName: view.viewerName,
      viewerEmail: view.viewerEmail,
      viewedAt: view.viewedAt,
      submittedAt: customFieldResponse?.createdAt,
      responses: responseList || [],
    };
  });

  return {
    responses,
    total: responses.length,
  };
}

export async function getLinkCustomFieldResponsesV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json({
    data: await getLinkCustomFieldResponsesCore(
      actor,
      context.organizationId,
      routeParam(params, "id"),
    ),
  });
}
