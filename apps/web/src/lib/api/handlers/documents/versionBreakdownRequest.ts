import { parseAnalyticsDateRange } from "@/features/analytics/server/dataroom/params/parseAnalyticsParams";
import type { ApiActor } from "@/features/auth/server/api-key/actor";
import { assertAnalyticsScope } from "@/lib/api/documentRoomScope.ts";

import "server-only";

import type { NextRequest } from "next/server";

import type { OrganizationId } from "@hvelv/shared/lib/ids";

import { ApiError } from "@/lib/api/errors";
import type { RouteParams } from "@/lib/api/routeParams";
import { tzFromParams } from "@/lib/localization/apiTz";

export interface VersionBreakdownRouteParams extends RouteParams {
  documentId: string;
  versionNumber: string;
}

/** Structural scope args shared by version-analytics handlers (both transports). */
export interface VersionScopeArgs {
  organizationId: OrganizationId;
  organizationTimezone: string | null;
  actor: ApiActor;
}

/** Version number + room scope shared by version-analytics handlers.
 * Required-range endpoints use this directly; optional-range endpoints
 * go through parseBreakdownRequest below. */
export async function parseVersionScope(
  request: NextRequest,
  context: VersionScopeArgs,
  params: VersionBreakdownRouteParams,
  options: { skipScope?: boolean | undefined } = {},
) {
  const { documentId, versionNumber: rawVersionNumber } = params;
  const versionNumber = /^\d{1,10}$/.test(rawVersionNumber.trim())
    ? Number(rawVersionNumber.trim())
    : NaN;

  if (isNaN(versionNumber) || versionNumber < 1) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid version number",
    });
  }

  const searchParams = request.nextUrl.searchParams;
  const scope = options.skipScope
    ? null
    : await assertAnalyticsScope({
        organizationId: context.organizationId,
        documentId,
        searchParams,
        actor: context.actor,
      });

  return { documentId, versionNumber, searchParams, scope };
}

export async function parseBreakdownRequest(
  request: NextRequest,
  context: VersionScopeArgs,
  params: VersionBreakdownRouteParams,
  options: { skipScope?: boolean | undefined } = {},
) {
  const { documentId, versionNumber, searchParams, scope } =
    await parseVersionScope(request, context, params, options);
  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const { startDate: sinceDate, endDate: untilDate } = parseAnalyticsDateRange(
    searchParams,
    timeZone,
    { start: "since", end: "until" },
  );

  return {
    documentId,
    versionNumber,
    searchParams,
    since: sinceDate ?? undefined,
    until: untilDate ?? undefined,
    scope,
  };
}
