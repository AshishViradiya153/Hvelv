import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  analyticsPage,
  isoDateQuery,
  optionalDate,
  toDocumentVisit,
  verifiedOnlyQuery,
} from "@/features/analytics/server/api-v1/schema";
import { v1ToDashboardRequest } from "@/features/analytics/server/api-v1/sessionParams";
import { listDocumentVisits } from "@/features/analytics/server/service/analytics.service";
import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import {
  cursorQuerySchema,
  resolveForwardCursorInput,
} from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import { booleanQuery } from "@/lib/api/queryParams";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { stripLocatorParams } from "@/lib/api/v1Resource";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";

export const documentVisitsQuerySchema = cursorQuerySchema
  .extend({
    since: isoDateQuery,
    until: isoDateQuery,
    verifiedOnly: verifiedOnlyQuery,
    viewer: z.string().min(1).max(200).optional(),
    downloadedOnly: booleanQuery.describe("Only visits that downloaded."),
  })
  .strict();

export async function listDocumentVisitsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const documentId = routeParam(params, "id");
  if (context.transport === "session") {
    const { getDocumentVisitsCore } =
      await import("@/lib/api/handlers/documents/[documentId]/visits/handlers");
    return NextResponse.json(
      await getDocumentVisitsCore(
        v1ToDashboardRequest(request, {
          verifiedKey: QUERY_KEYS.documentVisits.verifiedOnly,
          aliases: {
            since: QUERY_KEYS.documentVisits.createdFrom,
            until: QUERY_KEYS.documentVisits.createdTo,
            downloadedOnly: QUERY_KEYS.documentVisits.downloaded,
          },
          forwardOnly: true,
        }),
        {
          organizationId: context.organizationId,
          organizationTimezone: context.organization.timezone,
          actor: actorFromApiKey(context),
        },
        { documentId },
      ),
    );
  }
  const query = documentVisitsQuerySchema.parse(
    stripLocatorParams(Object.fromEntries(request.nextUrl.searchParams)),
  );
  const cursorInput = resolveForwardCursorInput(query);
  const result = await listDocumentVisits(
    actorFromApiKey(context),
    documentId,
    {
      page: 1,
      perPage: query.limit,
      since: optionalDate(query.since),
      until: optionalDate(query.until),
      verifiedOnly: query.verifiedOnly,
      viewer: query.viewer,
      downloadedOnly: query.downloadedOnly,
      ...(cursorInput ? { cursor: cursorInput } : {}),
    },
  );
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  return NextResponse.json(
    analyticsPage(result.visits.map(toDocumentVisit), result.nextCursor),
  );
}
