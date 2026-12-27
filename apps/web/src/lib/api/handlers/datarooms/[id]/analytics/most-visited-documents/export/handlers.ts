import { safeTrimOrUndefined } from "@hvelv/shared/lib/safeTrim";

import { resolveAnalyticsExportRange } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { listMostVisited } from "@/features/analytics/server/service/analytics.service";
import { mostVisitedParams } from "@/features/analytics/shared/dataroom/reads/analytics";
import { actorFromApiKey } from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import {
  exportRows,
  parseExportRequest,
} from "@/features/content/server/exports/exportQuery";
import {
  mostVisitedExport,
  mostVisitedFilename,
} from "@/features/content/server/exports/mostVisitedExport";
import { ALL_COLS as MOST_VISITED_ALL_COLS } from "@/features/content/shared/exports/columns/mostVisitedColumns";
import { EXPORT_MAX_ROWS } from "@/features/content/shared/exports/exportColumns";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

import "server-only";

import { NextRequest } from "next/server";

import { ApiError } from "@/lib/api/errors";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";

import {
  bearerAnalyticsArgs,
  type AnalyticsExportArgs,
  type ExportInput,
} from "../../analyticsExportArgs";

async function getMostVisitedExportCore(
  request: NextRequest,
  context: AnalyticsExportArgs,
  params: ExportInput,
) {
  const search = request.nextUrl.searchParams;
  const { format, timezone, columns } = parseExportRequest(
    search,
    MOST_VISITED_ALL_COLS,
    context.organizationTimezone,
  );
  const { startDate, endDate } = resolveAnalyticsExportRange(search, timezone, {
    start: "since",
    end: "until",
  });
  const listParams = mostVisitedParams(search);

  const result = await listMostVisited(context.actor, params.id, {
    groupId: safeTrimOrUndefined(search.get("groupId")),
    startDate,
    endDate,
    documentName: listParams.documentName,
    sortId: listParams.sortId,
    sortDesc: listParams.sortDesc,
    maxRows: EXPORT_MAX_ROWS,
  });
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Dataroom not found" });
  }

  return exportRows({
    translate: await serverMsgTranslator(),
    format,
    timezone,
    columns,
    rows: result.documents,
    truncated: result.total > result.documents.length,
    totalRows: result.total,
    build: mostVisitedExport,
    filename: mostVisitedFilename(format, { dataroomId: params.id }),
  });
}

export async function getMostVisitedExportV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  const dataroomId = routeParam(params, "id");
  await resolveRoomForApiActor(actor, dataroomId);
  return getMostVisitedExportCore(request, bearerAnalyticsArgs(context), {
    id: dataroomId,
  });
}
