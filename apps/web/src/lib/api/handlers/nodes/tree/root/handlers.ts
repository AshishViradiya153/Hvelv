import { getOrgTreeRoot } from "@/features/content/server/queries/folders/trees/orgTree";
import { readTagIds } from "@/features/content/shared/tables/params/tableParams";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import {
  assertValidTagIdParams,
  parseExcludeFolderIds,
} from "@/lib/api/placementParams";
import type { ContentFilter } from "@/lib/constants";

async function getTreeRootCore(
  request: NextRequest,
  context: {
    organizationId: string;
    userId: string;
    role: "owner" | "admin" | "member";
  },
) {
  const filterParam = request.nextUrl.searchParams.get("activeFilter");
  const activeFilter: ContentFilter =
    filterParam === "deleted" ? "deleted" : "organization";

  assertValidTagIdParams(request.nextUrl.searchParams);
  const tagIds = readTagIds(request.nextUrl.searchParams);
  const excludeFolderIds = parseExcludeFolderIds(request.nextUrl.searchParams);

  const isPersonal = request.nextUrl.searchParams.get("space") === "personal";
  const result = await getOrgTreeRoot({
    organizationId: context.organizationId,
    activeFilter,
    ownerId: isPersonal ? context.userId : undefined,
    ownOnlyUserId: undefined,
    tagIds,
    excludeFolderIds,
  });

  return result;
}

export async function getTreeRootV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json({
    data: await getTreeRootCore(request, {
      organizationId: context.organizationId,
      userId: actor.userId,
      role: actor.role,
    }),
  });
}
