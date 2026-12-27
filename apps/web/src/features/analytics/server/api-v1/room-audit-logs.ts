import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  analyticsPage,
  isoDateQuery,
  optionalDate,
  toRoomAudit,
  verifiedOnlyQuery,
} from "@/features/analytics/server/api-v1/schema";
import { v1ToDashboardRequest } from "@/features/analytics/server/api-v1/sessionParams";
import { listRoomAuditLogs } from "@/features/analytics/server/service/analytics.service";
import { DATAROOM_AUDIT_ACTIONS } from "@/features/analytics/shared/audit/auditLogTypes.ts";
import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import {
  cursorQuerySchema,
  resolveForwardCursorInput,
} from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { stripLocatorParams } from "@/lib/api/v1Resource";
import { AUDIT_LOG_VERIFIED } from "@/lib/constants/tableQueryKeys";

export const roomAuditQuerySchema = cursorQuerySchema
  .extend({
    start: isoDateQuery,
    end: isoDateQuery,
    since: isoDateQuery.describe(
      `Only events at or after this time. Each response returns at most \`limit\` rows (1-100); follow \`nextCursor\` until it is null, repeating the identical filters and \`since\` on every request. Not combinable with \`verifiedOnly\`.`,
    ),
    action: z.enum(DATAROOM_AUDIT_ACTIONS).optional(),
    groupId: z.string().min(1).max(100).optional(),
    actorType: z.enum(["VIEWER", "all"]).optional().default("VIEWER"),
    viewId: z.string().min(1).max(100).optional(),
    verifiedOnly: verifiedOnlyQuery,
  })
  .strict()
  .superRefine((query, ctx) => {
    if (query.since && query.verifiedOnly) {
      ctx.addIssue({
        code: "custom",
        path: ["verifiedOnly"],
        message: "`verifiedOnly` cannot be used with `since`",
      });
    }
  });

export async function listRoomAuditLogsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const dataroomId = routeParam(params, "id");
  if (context.transport === "session") {
    const { listRoomAuditLogsCore } =
      await import("@/lib/api/handlers/datarooms/[id]/audit-logs/handlers");
    return listRoomAuditLogsCore(
      v1ToDashboardRequest(request, {
        verifiedKey: AUDIT_LOG_VERIFIED,
        aliases: { since: "sinceDate" },
        rejectSinceWithVerifiedOnly: true,
        forwardOnly: true,
        unboundedAnalyticsRange: true,
      }),
      {
        organizationId: context.organizationId,
        organizationTimezone: context.organization.timezone,
        actor: actorFromApiKey(context),
      },
      { id: dataroomId },
    );
  }
  const query = roomAuditQuerySchema.parse(
    stripLocatorParams(Object.fromEntries(request.nextUrl.searchParams)),
  );
  const cursorInput = resolveForwardCursorInput(query);
  const result = await listRoomAuditLogs(actorFromApiKey(context), dataroomId, {
    page: 1,
    perPage: query.limit,
    groupId: query.groupId,
    startDate: optionalDate(query.start),
    endDate: optionalDate(query.end),
    sinceDate: optionalDate(query.since),
    action: query.action,
    actorType: query.actorType,
    viewId: query.viewId,
    verifiedOnly: query.verifiedOnly,
    includeTotal: query.includeTotal,
    includeActionOptions: false,
    ...(cursorInput ? { cursor: cursorInput } : {}),
  });
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  return NextResponse.json({
    ...analyticsPage(result.data.map(toRoomAudit), result.nextCursor),
    ...(query.includeTotal ? { totalCount: result.total } : {}),
    ...(result.truncated ? { truncated: true, total: result.total } : {}),
  });
}
