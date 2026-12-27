import {
  and,
  count,
  db,
  eq,
  inArray,
  isNull,
  type MemberRole,
  type SQL,
} from "@hvelv/db";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { View } from "@hvelv/db/schema";
import {
  asUserId,
  type OrganizationId,
  type UserId,
} from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { andAll } from "@/lib/db/sqlPredicates";
import { isUuid } from "@/lib/utils/isUuid";

export interface ViewsCountArgs {
  organizationId: OrganizationId;
  userId: UserId;
  role: MemberRole;
}

async function getLinksViewsCountCore(
  request: NextRequest,
  context: ViewsCountArgs,
): Promise<{ body: Record<string, number>; truncated: boolean }> {
  const searchParams = request.nextUrl.searchParams;
  const documentId = searchParams.get("documentId");
  const dataRoomId = searchParams.get("dataRoomId");

  if (!documentId && !dataRoomId) {
    throw new ApiError({
      code: "bad_request",
      message: "documentId or dataRoomId parameter is required",
    });
  }
  for (const id of [documentId, dataRoomId]) {
    if (id && !isUuid(id)) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid identifier parameter",
      });
    }
  }
  if (
    dataRoomId &&
    !(await roomVisibleToActor(dataRoomId, {
      userId: context.userId,
      scope: contentScopeForRole(context.role),
    }))
  ) {
    return { body: {}, truncated: false };
  }
  if (documentId) {
    try {
      await assertDocumentAccess(context.organizationId, documentId, {
        userId: context.userId,
        scope: contentScopeForRole(context.role),
      });
    } catch (error) {
      if (!(error instanceof ApiError && error.code === "not_found")) {
        throw error;
      }
      return { body: {}, truncated: false };
    }
  }

  const MAX_LINKS_PER_COUNT = 5000;

  const links = await db.query.Link.findMany({
    where: {
      RAW: (t) => {
        const linkConds: SQL[] = [eq(t.organizationId, context.organizationId)];
        if (documentId) linkConds.push(eq(t.documentId, documentId));
        if (dataRoomId) {
          linkConds.push(eq(t.dataRoomId, dataRoomId));
          linkConds.push(eq(t.linkType, "DATAROOM_LINK"));
        }
        return andAll(...linkConds);
      },
    },
    columns: {
      id: true,
      linkType: true,
    },
    limit: MAX_LINKS_PER_COUNT + 1,
  });

  if (links.length === 0) {
    return { body: {}, truncated: false };
  }

  const truncated = links.length > MAX_LINKS_PER_COUNT;
  const countedLinks = truncated ? links.slice(0, MAX_LINKS_PER_COUNT) : links;
  const linkIds = countedLinks.map((link) => link.id);
  const linkTypeMap = new Map(
    countedLinks.map((link) => [link.id, link.linkType]),
  );

  const documentLinkIds: string[] = [];
  const dataroomLinkIds: string[] = [];
  for (const link of countedLinks) {
    if (link.linkType === "DATAROOM_LINK") {
      dataroomLinkIds.push(link.id);
    } else {
      documentLinkIds.push(link.id);
    }
  }

  const documentViewCountsMap = new Map<string, number>();
  if (documentLinkIds.length > 0) {
    const documentViewCounts = await db
      .select({
        linkId: View.linkId,
        count: count(View.id),
      })
      .from(View)
      .where(
        and(
          inArray(View.linkId, documentLinkIds),
          eq(View.organizationId, context.organizationId),
          eq(View.isArchived, false),
        ),
      )
      .groupBy(View.linkId);

    for (const item of documentViewCounts) {
      if (item.linkId) {
        documentViewCountsMap.set(item.linkId, Number(item.count));
      }
    }
  }

  const dataroomViewCountsMap = new Map<string, number>();
  if (dataroomLinkIds.length > 0) {
    const dataroomViewCounts = await db
      .select({
        linkId: View.linkId,
        count: count(View.id),
      })
      .from(View)
      .where(
        and(
          inArray(View.linkId, dataroomLinkIds),
          eq(View.organizationId, context.organizationId),
          eq(View.viewType, "DATAROOM_VIEW"),
          isNull(View.documentId),
          eq(View.isArchived, false),
        ),
      )
      .groupBy(View.linkId);

    for (const item of dataroomViewCounts) {
      if (item.linkId) {
        dataroomViewCountsMap.set(item.linkId, Number(item.count));
      }
    }
  }

  const viewsCount: Record<string, number> = {};
  for (const linkId of linkIds) {
    const linkType = linkTypeMap.get(linkId);
    const countValue =
      linkType === "DATAROOM_LINK"
        ? (dataroomViewCountsMap.get(linkId) ?? 0)
        : (documentViewCountsMap.get(linkId) ?? 0);
    viewsCount[linkId] = countValue;
  }

  if (truncated) {
    console.warn("[views-count] link cap reached; some links are uncounted", {
      organizationId: context.organizationId,
      documentId,
      dataRoomId,
      limit: MAX_LINKS_PER_COUNT,
    });
  }

  return { body: viewsCount, truncated };
}

export async function getLinksViewsCountV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const { body, truncated } = await getLinksViewsCountCore(request, {
    organizationId: context.organizationId,
    userId: asUserId(actor.userId),
    role: actor.role,
  });
  return NextResponse.json(
    { data: body },
    { headers: truncated ? { "X-Hvelv-Truncated": "links" } : {} },
  );
}
