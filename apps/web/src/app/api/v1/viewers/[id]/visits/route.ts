import { NextResponse, type NextRequest } from "next/server";

import {
  actorFromApiKey,
  assertNotLinkScoped,
  withGateway,
  type ApiKeyContext,
} from "@/features/auth/server";
import { getViewer, getViewerVisits } from "@/features/content/server";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

function parseOptionalDate(raw: string | null, name: string) {
  if (!raw) return undefined;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid ${name} date`,
      details: [
        { path: name, code: "invalid_date", message: `Invalid ${name} date` },
      ],
    });
  }
  return date;
}

export const GET = withGateway(
  async (request: NextRequest, context: ApiKeyContext, params: RouteParams) => {
    const actor = actorFromApiKey(context);
    assertNotLinkScoped(actor, "Not found");
    if (actor.dataroomIds) {
      throw new ApiError({ code: "not_found", message: "Not found" });
    }
    const viewerId = routeParam(params, "id");
    const urlParams = request.nextUrl.searchParams;
    const cursor = urlParams.get("cursor")?.trim() || undefined;
    // getViewerVisits bounds page/perPage itself; no local clamping needed.
    const [viewer, result] = await Promise.all([
      getViewer({
        viewerId,
        organizationId: context.organizationId,
        callerUserId: actor.userId,
        callerMemberRole: actor.role,
        callerScope: actor.scope,
      }),
      getViewerVisits({
        viewerId,
        organizationId: actor.organizationId,
        callerUserId: actor.userId,
        callerMemberRole: actor.role,
        callerScope: actor.scope,
        page: Number(urlParams.get("page")),
        perPage: Number(urlParams.get("perPage")) || 10,
        sort: urlParams.get("sort") ?? undefined,
        since: parseOptionalDate(urlParams.get("since"), "since"),
        until: parseOptionalDate(urlParams.get("until"), "until"),
        contentName: urlParams.get("contentName") ?? undefined,
        ...(cursor ? { cursor } : {}),
        // The first page counts; cursor pages are keyset-only.
        includeTotal: cursor === undefined,
      }),
    ]);
    if (!viewer) {
      throw new ApiError({ code: "not_found", message: "Viewer not found" });
    }
    return NextResponse.json({ data: result });
  },
  { endpoint: "GET /v1/viewers/:id/visits", bucket: "analytics" },
);
