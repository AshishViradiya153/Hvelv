import { getAllFolders as fetchAllFolders } from "@/features/content/server/queries/folders/trees/allFolders";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { parseExcludeFolderIds } from "@/lib/api/placementParams";
import type { ContentFilter } from "@/lib/constants";

async function getAllFoldersCore(
  request: NextRequest,
  context: {
    organizationId: string;
    userId: string;
    role: "owner" | "admin" | "member";
  },
) {
  const searchParams = request.nextUrl.searchParams;
  const activeFilter: ContentFilter =
    searchParams.get("activeFilter") === "deleted" ? "deleted" : "organization";
  const excludeFolderIds = parseExcludeFolderIds(searchParams);

  const isPersonal = searchParams.get("space") === "personal";
  const folders = await fetchAllFolders({
    organizationId: context.organizationId,
    activeFilter,
    ownerId: isPersonal ? context.userId : undefined,
    ownOnlyUserId: undefined,
    excludeFolderIds,
  });

  return folders;
}

export async function getAllFoldersV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json({
    data: await getAllFoldersCore(request, {
      organizationId: context.organizationId,
      userId: actor.userId,
      role: actor.role,
    }),
  });
}
