import type { MemberRole } from "@hvelv/db";

import { resolveTabLabels } from "@/features/content/server/queries/workbench/resolveTabLabels";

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
import { ApiError } from "@/lib/api/errors";
import { parseUuidListParam } from "@/lib/api/placementParams";
import { isUuid } from "@/lib/utils/isUuid";

function csv(searchParams: URLSearchParams, key: string): string[] {
  return parseUuidListParam(searchParams.get(key), key, { max: 500 });
}

export interface WorkbenchLabelsArgs {
  organizationId: OrganizationId;
  userId: UserId;
  role: MemberRole;
}

async function getWorkbenchTabLabelsCore(
  request: NextRequest,
  context: WorkbenchLabelsArgs,
) {
  const searchParams = request.nextUrl.searchParams;

  const rawDataroomId = searchParams.get("dataroomId")?.trim() || undefined;
  if (rawDataroomId && !isUuid(rawDataroomId)) {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid dataroomId: ${String(rawDataroomId)}`,
    });
  }
  const labels = await resolveTabLabels(context, {
    documentIds: csv(searchParams, "documentIds"),
    folderIds: csv(searchParams, "folderIds"),
    linkIds: csv(searchParams, "linkIds"),
    dataroomId: rawDataroomId,
  });

  return { labels };
}

/** GET so the auth gateway's active-org fallback applies; a body would demand an explicit org locator. */

export async function getWorkbenchTabLabelsV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json({
    data: await getWorkbenchTabLabelsCore(request, {
      organizationId: context.organizationId,
      userId: asUserId(actor.userId),
      role: actor.role,
    }),
  });
}
