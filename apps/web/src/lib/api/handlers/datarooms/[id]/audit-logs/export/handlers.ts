/* @license Enterprise */

import { safeTrimOrUndefined } from "@hvelv/shared/lib/safeTrim";

import { resolveAnalyticsExportRange } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import { exportRoomAuditLogs } from "@/features/analytics/server/service/analytics.service";
import { isDataroomAuditAction } from "@/features/analytics/shared/audit/auditLogTypes";
import {
  actorFromApiKey,
  type ApiActor,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import {
  auditLogsExport,
  auditLogsFilename,
} from "@/features/content/server/exports/auditLogsExport";
import {
  exportRows,
  parseExportRequest,
} from "@/features/content/server/exports/exportQuery";
import { ALL_COLS as AUDIT_LOG_ALL_COLS } from "@/features/content/shared/exports/columns/auditLogColumns";
import { EXPORT_MAX_ROWS } from "@/features/content/shared/exports/exportColumns";
import { readVerifiedOnly } from "@/features/content/shared/tables/params/tableParams";

import "server-only";

import { NextRequest } from "next/server";

import { type OrganizationId } from "@hvelv/shared/lib/ids";

import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { ApiError } from "@/lib/api/errors";
import {
  parseAuditActorType,
  requireKnownAction,
} from "@/lib/api/handlers/audit-logs/params";
import { readJsonList } from "@/lib/api/queryParams";
import {
  routeParam,
  type RouteParams as BaseRouteParams,
} from "@/lib/api/routeParams";
import { AUDIT_LOG_VERIFIED } from "@/lib/constants/tableQueryKeys";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";

type RouteParams = BaseRouteParams & {
  id: string;
};

export interface AuditExportArgs {
  organizationId: OrganizationId;
  organizationTimezone: string | null;
  actor: ApiActor;
}

async function getAuditLogsExportCore(
  request: NextRequest,
  context: AuditExportArgs,
  params: RouteParams,
) {
  const search = request.nextUrl.searchParams;
  const { format, timezone, columns } = parseExportRequest(
    search,
    AUDIT_LOG_ALL_COLS,
    context.organizationTimezone,
  );
  const { startDate, endDate } = resolveAnalyticsExportRange(search, timezone, {
    start: "since",
    end: "until",
  });

  const actorType = parseAuditActorType(search);

  const result = await exportRoomAuditLogs(
    context.actor,
    params.id,
    {
      groupId: safeTrimOrUndefined(search.get("groupId")),
      startDate,
      endDate,
      actorType,
      verifiedOnly: readVerifiedOnly(search, AUDIT_LOG_VERIFIED),
      actors: readJsonList(search, "actors"),
      actions: readJsonList(search, "actions")?.map((value) =>
        requireKnownAction(value, isDataroomAuditAction),
      ),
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
    build: auditLogsExport,
    filename: auditLogsFilename(format, { dataroomId: params.id }),
  });
}

export async function getAuditLogsExportV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  const dataroomId = routeParam(params, "id");
  await resolveRoomForApiActor(actor, dataroomId);
  return getAuditLogsExportCore(
    request,
    {
      organizationId: context.organizationId,
      organizationTimezone: context.organization.timezone,
      actor,
    },
    { ...params, id: dataroomId },
  );
}
