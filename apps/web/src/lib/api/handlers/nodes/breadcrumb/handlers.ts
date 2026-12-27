import { orgFolderBreadcrumbs } from "@/features/content/server/queries/rooms/orgBreadcrumbs";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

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
import type { ContentFilter } from "@/lib/constants";

export interface BreadcrumbArgs {
  organizationId: OrganizationId;
  userId: UserId;
  role: "owner" | "admin" | "member";
}

async function getBreadcrumbFoldersCore(
  request: NextRequest,
  context: BreadcrumbArgs,
) {
  const searchParams = request.nextUrl.searchParams;
  const activeFilter: ContentFilter =
    searchParams.get("filter") === "deleted" ? "deleted" : "organization";

  const targetFolderId = searchParams.get("folderId");

  if (!targetFolderId) {
    return { folders: [] };
  }

  const isPersonal = searchParams.get("space") === "personal";
  const folders = await orgFolderBreadcrumbs(
    targetFolderId,
    context.organizationId,
    activeFilter,
    isPersonal ? context.userId : undefined,
    undefined,
  );

  return { folders };
}

export async function getBreadcrumbFoldersV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json({
    data: await getBreadcrumbFoldersCore(request, {
      organizationId: context.organizationId,
      userId: asUserId(actor.userId),
      role: actor.role,
    }),
  });
}
