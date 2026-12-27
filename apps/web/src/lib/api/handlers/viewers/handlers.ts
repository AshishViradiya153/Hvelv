import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import * as viewers from "@/features/content/server/viewers.service";
import {
  readPageParams,
  readTagIds,
  readVerifiedOnly,
  readViewerListFilters,
  resolveDateFilter,
} from "@/features/content/shared/tables/params/tableParams";
import {
  clientCacheHeaders,
  isUnchanged,
  notModifiedResponse,
} from "@/lib/api/clientCache";
import { ApiError } from "@/lib/api/errors";
import { assertValidTagIdParams } from "@/lib/api/placementParams";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { timezoneBoundResolver, tzFromParams } from "@/lib/localization/apiTz";
import { contentEtag } from "@/lib/storage/httpEtag";
import { isUuid } from "@/lib/utils/isUuid";

/** How long a contact record may be reused before it is asked for again. */
const CONTACT_DETAIL_MAX_AGE_SEC = 60;

export interface ViewersListArgs {
  organizationTimezone: string | null;
  actor: import("@/features/auth/server/api-key/actor").ApiActor;
}

export async function listViewersCore(
  request: NextRequest,
  context: ViewersListArgs,
) {
  const searchParams = request.nextUrl.searchParams;
  const isArchived = searchParams.get("isArchived") === "true";
  const { page, perPage } = readPageParams(searchParams);
  const sort =
    searchParams.get("viewersSort") || searchParams.get("sort") || undefined;
  const search = searchParams.get("search") || undefined;
  assertValidTagIdParams(searchParams);
  const tagIds = readTagIds(searchParams);
  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const lastActivity = resolveDateFilter(
    searchParams,
    "viewers",
    timezoneBoundResolver(timeZone),
  );
  const verifiedOnly = readVerifiedOnly(
    searchParams,
    QUERY_KEYS.viewers.verifiedOnly,
  );
  const { downloadedOnly, invited, internal, roomId } =
    readViewerListFilters(searchParams);
  if (roomId && !isUuid(roomId)) {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid roomId filter: ${String(roomId)}`,
    });
  }

  const result = await viewers.listViewers(context.actor, {
    isArchived,
    page,
    perPage,
    sort,
    search,
    tagIds,
    lastActivity,
    verifiedOnly,
    downloadedOnly,
    invited,
    internal,
    dataroomId: roomId,
  });

  return result;
}

async function getViewerByIdCore(
  request: NextRequest,
  actor: import("@/features/auth/server/api-key/actor").ApiActor,
  viewerId: string,
  envelopeData: boolean,
) {
  const viewer = await viewers.findViewer(actor, viewerId);
  if (!viewer) {
    throw new ApiError({
      code: "not_found",
      message: "Viewer not found",
    });
  }

  // Rarely changing contact record, reused briefly; the validator covers the whole answer.
  const etag = contentEtag(viewer);
  const maxAgeSeconds = CONTACT_DETAIL_MAX_AGE_SEC;

  if (isUnchanged(request, etag)) {
    return notModifiedResponse({ etag, maxAgeSeconds });
  }

  return NextResponse.json(envelopeData ? { data: viewer } : viewer, {
    headers: clientCacheHeaders({ etag, maxAgeSeconds }),
  });
}

export async function getViewerByIdV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return getViewerByIdCore(
    request,
    actor,
    routeParam(params, "viewerId"),
    true,
  );
}
