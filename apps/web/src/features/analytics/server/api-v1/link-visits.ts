import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  analyticsPage,
  isoDateQuery,
  optionalDate,
  toLinkVisit,
  verifiedOnlyQuery,
} from "@/features/analytics/server/api-v1/schema";
import { v1ToDashboardRequest } from "@/features/analytics/server/api-v1/sessionParams";
import { listLinkVisits } from "@/features/analytics/server/service/analytics.service";
import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import {
  cursorQuerySchema,
  resolveForwardCursorInput,
} from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { stripLocatorParams } from "@/lib/api/v1Resource";
import { linkVerifiedKey } from "@/lib/constants/tableQueryKeys";

export const linkVisitsQuerySchema = cursorQuerySchema
  .extend({
    since: isoDateQuery,
    until: isoDateQuery,
    verifiedOnly: verifiedOnlyQuery,
    viewer: z.string().min(1).max(200).optional(),
  })
  .strict();

export async function listLinkVisitsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const linkId = routeParam(params, "id");
  if (context.transport === "session") {
    const { getLinkVisitsCore } =
      await import("@/lib/api/handlers/links/[linkId]/visits/handlers");
    return NextResponse.json({
      data: await getLinkVisitsCore(
        v1ToDashboardRequest(request, {
          verifiedKey: linkVerifiedKey(linkId),
          isoDatesAsEpochMillis: true,
          forwardOnly: true,
        }),
        { actor: actorFromApiKey(context) },
        { linkId },
      ),
    });
  }
  const query = linkVisitsQuerySchema.parse(
    stripLocatorParams(Object.fromEntries(request.nextUrl.searchParams)),
  );
  const cursorInput = resolveForwardCursorInput(query);
  const result = await listLinkVisits(actorFromApiKey(context), linkId, {
    page: 1,
    perPage: query.limit,
    since: optionalDate(query.since),
    until: optionalDate(query.until),
    verifiedOnly: query.verifiedOnly,
    viewer: query.viewer,
    ...(cursorInput ? { cursor: cursorInput } : {}),
  });
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  return NextResponse.json(
    analyticsPage(result.visits.map(toLinkVisit), result.nextCursor),
  );
}
