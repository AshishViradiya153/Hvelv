import { runPipe } from "@/features/analytics/server/utils/analyticsHelpers";
import { assertFeatureAllowed } from "@/features/billing/server/assertPlanLimit";

import "server-only";

import { NextRequest } from "next/server";

import { asUserId } from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import type { OrganizationContext } from "@/lib/api/context";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { handleViewApiRoute } from "@/lib/api/viewHandlers";
import { getViewUserAgent as fetchViewUserAgent } from "@/lib/tinybird/pipes";

interface ViewUserAgentRouteParams extends RouteParams {
  viewId: string;
}

type ViewActorArgs = Pick<
  OrganizationContext,
  "organizationId" | "userId" | "role" | "role"
>;

async function getViewUserAgentCore(
  request: NextRequest,
  context: ViewActorArgs,
  params: ViewUserAgentRouteParams,
) {
  await assertFeatureAllowed(
    context.organizationId,
    "viewerLocation",
    "Viewer location and device info require the Pro plan. Upgrade to view it.",
  );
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
    async ({ view }) => {
      // Decoration on the visit page: a pipe failure must not 500 the document.
      const result = await runPipe(
        "viewUserAgent",
        fetchViewUserAgent({
          organizationId: context.organizationId,
          viewId: params.viewId,
          // Verified view's document keeps the pipe's document-sorted prefix
          // scan.
          ...(view.documentId ? { documentId: view.documentId } : {}),
        }),
      );

      // Never ship viewer IP/UA to the browser; the UI shows device/OS/geo only.
      return result.data.map((row) => ({
        device: row.device,
        browser: row.browser,
        os: row.os,
        country: row.country,
        city: row.city,
      }));
    },
  );
}

// handleViewApiRoute already envelops; return as-is.
export async function getViewUserAgentV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return getViewUserAgentCore(
    request,
    {
      organizationId: context.organizationId,
      userId: asUserId(actor.userId),
      role: actor.role,
    },
    { viewId: routeParam(params, "viewId") },
  );
}
