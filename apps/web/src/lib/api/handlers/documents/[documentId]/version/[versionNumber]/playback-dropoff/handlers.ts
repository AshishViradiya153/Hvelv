import { listExternalViewIds } from "@/features/analytics/server/versions/versionAnalytics";
import { parseVersionNumbers } from "@/features/analytics/server/versions/viewParams";
import {
  isEmptyScope,
  resolveViewIdsParam,
} from "@/features/analytics/server/viewers/viewerAnalytics";
import {
  mergeDropoffRows,
  parseBucketSize,
} from "@/features/analytics/shared/playback/playbackDropoff";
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
import {
  fetchByViewIds,
  flatMapViewIdChunks,
} from "@/lib/tinybird/chunkedViewIds";
import {
  getVersionPlaybackDropoff as fetchVersionPlaybackDropoff,
  getVersionPlaybackMaxReach,
} from "@/lib/tinybird/pipes";
import { formatDateForTinybird } from "@/lib/utils/text/format";

interface PlaybackDropoffParams extends RouteParams {
  documentId: string;
  versionNumber: string;
}

export async function getVersionPlaybackDropoffCore(
  request: NextRequest,
  context: VersionScopeArgs,
  params: PlaybackDropoffParams,
) {
  const {
    documentId,
    versionNumber,
    searchParams,
    since: sinceDate,
    until: untilDate,
  } = await parseBreakdownRequest(request, context, params);
  const since = sinceDate ? formatDateForTinybird(sinceDate) : undefined;
  const until = untilDate ? formatDateForTinybird(untilDate) : undefined;
  const excludeInternal = readExcludeInternal(searchParams);
  let scopedViewIds = await resolveViewIdsParam(db, {
    documentId,
    organizationId: context.organizationId,
    searchParams,
    since: sinceDate ?? undefined,
    until: untilDate ?? undefined,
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
      until: untilDate ?? undefined,
      excludeDownloadOnly: true,
      periodScopedBy: "event",
    });
    if (externalViewIds.length === 0) {
      return { data: [] };
    }
    scopedViewIds = externalViewIds;
  }

  const versionsToValidate = parseVersionNumbers(searchParams, versionNumber);
  await validateDocumentVersions(
    documentId,
    context.organizationId,
    versionsToValidate,
  );

  const bucketSize = parseBucketSize(searchParams.get("bucketSize"));

  const baseParams = {
    organizationId: context.organizationId,
    documentId,
    ...(versionsToValidate.length > 1
      ? { versionNumbers: versionsToValidate }
      : { versionNumber: versionsToValidate[0] }),
    ...(since != null && since !== "" && { since }),
    ...(until != null && until !== "" && { until }),
  };

  // Scoped: precompute reach for chunk coherence. Unscoped: pipe derives it.
  const maxReach =
    scopedViewIds === undefined
      ? undefined
      : (
          await flatMapViewIdChunks(scopedViewIds, async (viewIds) => {
            const result = await getVersionPlaybackMaxReach({
              ...baseParams,
              viewIds,
            });
            return result.data;
          })
        ).reduce((max, row) => Math.max(max, row.reach), 0);

  const rows = await fetchByViewIds(scopedViewIds, (viewIds) =>
    fetchVersionPlaybackDropoff({
      ...baseParams,
      bucketSize,
      ...(maxReach !== undefined && { maxReach }),
      viewIds,
    }),
  );

  const data = mergeDropoffRows(rows);

  return { data };
}

// Core payload is already enveloped; return as-is.
export async function getVersionPlaybackDropoffV1(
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
    await getVersionPlaybackDropoffCore(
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
