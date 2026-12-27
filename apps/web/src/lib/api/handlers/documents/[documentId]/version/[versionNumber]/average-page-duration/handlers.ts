import { listExternalViewIds } from "@/features/analytics/server/versions/versionAnalytics";
import { parseVersionNumbers } from "@/features/analytics/server/versions/viewParams";
import {
  isEmptyScope,
  resolveViewIdsParam,
} from "@/features/analytics/server/viewers/viewerAnalytics";
import { mergeAvgPageDurations } from "@/features/analytics/shared/utils/analytics";
import { readExcludeInternal } from "@/features/analytics/shared/versions/versionAnalyticsParams";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db } from "@hvelv/db";
import { asUserId } from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { resolveDocumentForAccess } from "@/lib/api/documentOwnership";
import { validateDocumentVersions } from "@/lib/api/handlers/documents/documentRouteValidation";
import {
  parseBreakdownRequest,
  type VersionScopeArgs,
} from "@/lib/api/handlers/documents/versionBreakdownRequest";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { fetchByViewIds } from "@/lib/tinybird/chunkedViewIds";
import { getVersionAvgPageDuration as fetchAvgPageDuration } from "@/lib/tinybird/pipes";
import { formatDateForTinybird } from "@/lib/utils/text/format";

interface AveragePageDurationParams extends RouteParams {
  documentId: string;
  versionNumber: string;
}

type AveragePageDurationOptions = {
  skipValidation?: boolean | undefined;
  skipRoomScope?: boolean | undefined;
};

export async function getVersionAvgPageDurationCore(
  request: NextRequest,
  context: VersionScopeArgs,
  params: AveragePageDurationParams,
  options: AveragePageDurationOptions = {},
) {
  const {
    documentId,
    versionNumber,
    searchParams,
    since: sinceDate,
    until: untilDate,
  } = await parseBreakdownRequest(request, context, params, {
    skipScope: options.skipRoomScope,
  });
  const excludeInternal = readExcludeInternal(searchParams);
  const since = sinceDate ? formatDateForTinybird(sinceDate) : undefined;
  const until = untilDate ? formatDateForTinybird(untilDate) : undefined;

  const versionsToValidate = parseVersionNumbers(searchParams, versionNumber);

  if (!options.skipValidation) {
    await validateDocumentVersions(
      documentId,
      context.organizationId,
      versionsToValidate,
    );
  }

  const periodEnd = untilDate ?? new Date();
  let scopedViewIds = await resolveViewIdsParam(db, {
    documentId,
    organizationId: context.organizationId,
    searchParams,
    since: sinceDate ?? undefined,
    until: periodEnd,
    excludeInternal,
    periodScopedBy: "event",
  });

  if (isEmptyScope(scopedViewIds)) {
    return { data: [] };
  }

  if (scopedViewIds === undefined && excludeInternal) {
    const externalViewIds = await listExternalViewIds(db, {
      documentId,
      organizationId: context.organizationId,
      since: sinceDate ?? undefined,
      until: periodEnd,
      periodScopedBy: "event",
      excludeDownloadOnly: true,
    });
    if (!externalViewIds.length) {
      return { data: [] };
    }
    scopedViewIds = externalViewIds;
  }

  const baseParams = {
    organizationId: context.organizationId,
    documentId,
    ...(versionsToValidate.length > 1
      ? { versionNumbers: versionsToValidate }
      : { versionNumber: versionsToValidate[0] }),
    ...(since != null && since !== "" && { since }),
    ...(until != null && until !== "" && { until }),
  };

  const data = await fetchByViewIds(scopedViewIds, (viewIds) =>
    fetchAvgPageDuration({ ...baseParams, viewIds }),
  );

  // Each chunked request returns sums/counts; merge before the caller divides.
  return { data: mergeAvgPageDurations(data) };
}

// Core payload is already enveloped; return as-is.
export async function getVersionAvgPageDurationV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const args = {
    organizationId: context.organizationId,
    userId: asUserId(actor.userId),
    role: actor.role,
  };
  const documentId = routeParam(params, "id");
  await resolveDocumentForAccess(args, documentId);
  return NextResponse.json(
    await getVersionAvgPageDurationCore(
      request,
      {
        organizationId: context.organizationId,
        organizationTimezone: context.organization.timezone,
        actor,
      },
      {
        documentId,
        versionNumber: routeParam(params, "versionNumber"),
      },
    ),
  );
}
