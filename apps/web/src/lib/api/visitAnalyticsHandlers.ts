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

interface VisitViewParams extends RouteParams {
  viewId: string;
}

export function createViewTrackPipeHandlerV1(
  fetchPipe: (args: {
    organizationId: string;
    documentId: string;
    viewId: string;
    since?: string | undefined;
    until?: string | undefined;
  }) => Promise<{ data: unknown }>,
) {
  return async function trackViewV1(
    request: NextRequest,
    context: ApiKeyContext,
    params: RouteParams,
  ) {
    const actor = actorFromApiKey(context);
    assertOrgScoped(actor);
    return runTrackView(
      request,
      {
        organizationId: context.organizationId,
        userId: asUserId(actor.userId),
        role: actor.role,
      },
      { viewId: routeParam(params, "viewId") },
      fetchPipe,
    );
  };
}

async function runTrackView(
  request: NextRequest,
  context: Pick<
    OrganizationContext,
    "organizationId" | "userId" | "role" | "role"
  >,
  params: VisitViewParams,
  fetchPipe: (args: {
    organizationId: string;
    documentId: string;
    viewId: string;
    since?: string | undefined;
    until?: string | undefined;
  }) => Promise<{ data: unknown }>,
) {
  const searchParams = request.nextUrl.searchParams;
  const linkId = searchParams.get("linkId") || undefined;
  const documentId = searchParams.get("documentId") || undefined;

  return handleViewApiRoute(
    request,
    context,
    {
      ...params,
      ...(linkId && { linkId }),
      ...(documentId && { documentId }),
    },
    async ({ view, since, until }) => {
      if (!view.documentId) {
        throw new ApiError({
          code: "not_found",
          message: "View not found",
        });
      }

      if (view.isDownloadOnly) {
        return [];
      }

      const result = await fetchPipe({
        organizationId: context.organizationId,
        documentId: view.documentId,
        viewId: params.viewId,
        since,
        until,
      });

      return result.data;
    },
  );
}
