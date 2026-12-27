import { safeTrimOrUndefined } from "@hvelv/shared/lib/safeTrim";

import { resolveAnalyticsExportRange } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { exportRoomVisits } from "@/features/analytics/server/service/analytics.service";
import { recentVisitsParams } from "@/features/analytics/shared/dataroom/reads/analytics";
import { actorFromApiKey } from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import {
  exportRows,
  parseExportRequest,
} from "@/features/content/server/exports/exportQuery";
import {
  recentVisitsExport,
  recentVisitsFilename,
} from "@/features/content/server/exports/recentVisitsExport";
import { ALL_COLS as RECENT_VISITS_ALL_COLS } from "@/features/content/shared/exports/columns/recentVisitsColumns";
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

async function getRecentVisitsExportCore(
  request: NextRequest,
  context: AnalyticsExportArgs,
  params: ExportInput,
) {
  const search = request.nextUrl.searchParams;
  const { format, timezone, columns } = parseExportRequest(
    search,
    RECENT_VISITS_ALL_COLS,
    context.organizationTimezone,
  );
  const { startDate, endDate } = resolveAnalyticsExportRange(search, timezone, {
    start: "since",
    end: "until",
  });
  const listParams = recentVisitsParams(search);

  const result = await exportRoomVisits(
    context.actor,
    params.id,
    {
      startDate,
      endDate,
      groupId: safeTrimOrUndefined(search.get("groupId")),
      linkId: safeTrimOrUndefined(search.get("linkId")),
      viewers: listParams.viewers,
      verifiedOnly: listParams.verifiedOnly,
      sortId: listParams.sortId,
      sortDesc: listParams.sortDesc,
    },
    EXPORT_MAX_ROWS,
  );
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Dataroom not found" });
  }

  return exportRows({
    translate: await serverMsgTranslator(),
    format,
    timezone,
    columns,
    rows: result.visits,
    truncated: result.truncated,
    totalRows: result.total,
    build: recentVisitsExport,
    filename: recentVisitsFilename(format, { dataroomId: params.id }),
  });
}

export async function getRecentVisitsExportV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  const dataroomId = routeParam(params, "id");
  await resolveRoomForApiActor(actor, dataroomId);
  return getRecentVisitsExportCore(request, bearerAnalyticsArgs(context), {
    id: dataroomId,
  });
}
