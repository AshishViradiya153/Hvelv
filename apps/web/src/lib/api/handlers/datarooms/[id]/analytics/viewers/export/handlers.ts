/* @license Enterprise */

import { safeTrimOrUndefined } from "@hvelv/shared/lib/safeTrim";

import { resolveAnalyticsExportRange } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { exportRoomViewers } from "@/features/analytics/server/service/analytics.service";
import { actorFromApiKey } from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import {
  exportRows,
  parseExportRequest,
} from "@/features/content/server/exports/exportQuery";
import {
  viewersExport,
  viewersFilename,
} from "@/features/content/server/exports/viewersExport";
import { ALL_COLS as VIEWERS_ALL_COLS } from "@/features/content/shared/exports/columns/viewersColumns";
import { EXPORT_MAX_ROWS } from "@/features/content/shared/exports/exportColumns";
import { readVerifiedOnly } from "@/features/content/shared/tables/params/tableParams";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

import "server-only";

import { NextRequest } from "next/server";

import { ApiError } from "@/lib/api/errors";
import { readJsonList } from "@/lib/api/queryParams";
import { AUDIT_VIEWER_VERIFIED } from "@/lib/constants/tableQueryKeys";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";

import {
  bearerAnalyticsArgs,
  type AnalyticsExportArgs,
  type ExportInput,
} from "../../analyticsExportArgs";

async function getViewersExportCore(
  request: NextRequest,
  context: AnalyticsExportArgs,
  params: ExportInput,
) {
  const search = request.nextUrl.searchParams;
  const { format, timezone, columns } = parseExportRequest(
    search,
    VIEWERS_ALL_COLS,
    context.organizationTimezone,
  );
  const { startDate, endDate } = resolveAnalyticsExportRange(search, timezone, {
    start: "since",
    end: "until",
  });

  const result = await exportRoomViewers(
    context.actor,
    params.id,
    {
      groupId: safeTrimOrUndefined(search.get("groupId")),
      linkId: safeTrimOrUndefined(search.get("linkId")),
      startDate,
      endDate,
      verifiedOnly: readVerifiedOnly(search, AUDIT_VIEWER_VERIFIED),
      viewers: readJsonList(search, "viewers"),
      targets: readJsonList(search, "targets"),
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
    rows: result.data,
    truncated: result.truncated,
    totalRows: result.total,
    build: viewersExport,
    filename: viewersFilename(format, { dataroomId: params.id }),
  });
}

export async function getViewersExportV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  const dataroomId = routeParam(params, "id");
  await resolveRoomForApiActor(actor, dataroomId);
  return getViewersExportCore(request, bearerAnalyticsArgs(context), {
    id: dataroomId,
  });
}
