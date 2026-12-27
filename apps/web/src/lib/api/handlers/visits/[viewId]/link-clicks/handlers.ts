import "server-only";

import { NextRequest } from "next/server";

import { asUserId } from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import type { OrganizationContext } from "@/lib/api/context";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { handleViewApiRoute } from "@/lib/api/viewHandlers";
import { getViewLinkClicks as fetchViewLinkClicks } from "@/lib/tinybird/pipes";

interface ViewLinkClicksRouteParams extends RouteParams {
  viewId: string;
}
type ViewActorArgs = Pick<
  OrganizationContext,
  "organizationId" | "userId" | "role" | "role"
>;

async function getViewLinkClicksCore(
  request: NextRequest,
  context: ViewActorArgs,
  params: ViewLinkClicksRouteParams,
) {
  const searchParams = request.nextUrl.searchParams;
  const linkId = searchParams.get("linkId") || undefined;
  const documentId = searchParams.get("documentId") || undefined;
  const versionNumberParam = searchParams.get("versionNumber");
  if (versionNumberParam != null) {
    const trimmed = versionNumberParam.trim();
    if (!/^\d{1,10}$/.test(trimmed)) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid version number",
      });
    }
  }
  const versionNumber = versionNumberParam
    ? Number(versionNumberParam.trim())
    : undefined;
  return handleViewApiRoute(
    request,
    context,
    {
      ...params,
      ...(linkId && { linkId }),
      ...(documentId && { documentId }),
    },
    async (_args) => {
      // Tracked regardless of `isDownloadOnly` — download-only views still
      // record link clicks when they occur.
      const result = await fetchViewLinkClicks({
        organizationId: context.organizationId,
        viewId: params.viewId,
        ...(linkId && { linkId }),
        versionNumber,
      });
      return result.data;
    },
  );
}

// handleViewApiRoute already envelops; return as-is.
export async function getViewLinkClicksV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return getViewLinkClicksCore(
    request,
    {
      organizationId: context.organizationId,
      userId: asUserId(actor.userId),
      role: actor.role,
    },
    { viewId: routeParam(params, "viewId") },
  );
}
