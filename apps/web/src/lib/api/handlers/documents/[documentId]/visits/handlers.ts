import { listDocumentVisits } from "@/features/analytics/server/service/analytics.service";
import {
  readPageParams,
  readVerifiedOnly,
  readViewerFilter,
  resolveDateFilter,
} from "@/features/content/shared/tables/params/tableParams";

import "server-only";

import { NextRequest } from "next/server";

import { assertScopedDocumentRoom } from "@/lib/api/documentRoomScope.ts";
import { ApiError } from "@/lib/api/errors";
import { readBooleanParam } from "@/lib/api/queryParams";
import type { RouteParams } from "@/lib/api/routeParams";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { timezoneBoundResolver, tzFromParams } from "@/lib/localization/apiTz";

interface DocumentVisitsRouteParams extends RouteParams {
  documentId: string;
}

export interface DocVisitsArgs {
  organizationId: string;
  organizationTimezone: string | null;
  actor: import("@/features/auth/server/api-key/actor").ApiActor;
}

export async function getDocumentVisitsCore(
  request: NextRequest,
  context: DocVisitsArgs,
  params: DocumentVisitsRouteParams,
) {
  const searchParams = request.nextUrl.searchParams;
  const { page, perPage } = readPageParams(searchParams);
  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const viewedAtBounds = resolveDateFilter(
    searchParams,
    "documentVisits",
    timezoneBoundResolver(timeZone),
  );
  const since = viewedAtBounds?.createdFrom;
  const until = viewedAtBounds?.createdToExclusive;
  const verifiedOnly = readVerifiedOnly(searchParams);
  const viewer = readViewerFilter(searchParams);
  const downloadedOnly =
    readBooleanParam(searchParams, QUERY_KEYS.documentVisits.downloaded) ??
    false;
  const agreementOnly =
    readBooleanParam(searchParams, QUERY_KEYS.documentVisits.agreement) ??
    false;
  const internalOnly =
    readBooleanParam(searchParams, QUERY_KEYS.documentVisits.internal) ?? false;

  const actor = context.actor;
  const dataroomId = await assertScopedDocumentRoom({
    organizationId: context.organizationId,
    documentId: params.documentId,
    searchParams,
    actor,
  });

  const incremental = readBooleanParam(searchParams, "incremental") ?? false;
  // Only the signed opaque cursor is accepted; there is no unsigned
  // position fallback (it truncated to milliseconds and skipped rows).
  const cursor = searchParams.get("cursor")?.trim() || undefined;

  const result = await listDocumentVisits(actor, params.documentId, {
    ...(dataroomId ? { dataroomId } : {}),
    page,
    perPage,
    since,
    until,
    verifiedOnly,
    viewer,
    downloadedOnly,
    agreementOnly,
    internalOnly,
    incremental,
    ...(cursor ? { cursor } : {}),
  });
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Document not found" });
  }

  return result;
}
