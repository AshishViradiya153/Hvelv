import {
  getDocumentVisits,
  type DocumentVisit,
} from "@/features/analytics/server/queries/visits/docs/docVisits";
import { type VisitCursor } from "@/features/analytics/server/queries/visits/visitCursor";
import { resolveDocumentVisitRooms } from "@/features/analytics/server/service/analytics.service";
import {
  actorFromApiKey,
  assertNotLinkScoped,
  type ApiActor,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import {
  visitsExport,
  visitsFilename,
} from "@/features/content/server/exports/docVisitsExport";
import {
  assertExportRange,
  exportRows,
  paginateExportCursor,
  parseExportRequest,
  readIsoDate,
} from "@/features/content/server/exports/exportQuery";
import { ALL_COLS as DOC_VISITS_ALL_COLS } from "@/features/content/shared/exports/columns/docVisitsColumns";
import {
  readVerifiedOnly,
  readViewerFilter,
} from "@/features/content/shared/tables/params/tableParams";

import "server-only";

import { NextRequest } from "next/server";

import { asUserId, type OrganizationId } from "@hvelv/shared/lib/ids";

import { resolveDocumentForAccess } from "@/lib/api/documentOwnership";
import { assertScopedDocumentRoom } from "@/lib/api/documentRoomScope.ts";
import { ApiError } from "@/lib/api/errors";
import { readBooleanParam } from "@/lib/api/queryParams";
import { excludedRoomIds } from "@/lib/api/roomExclusion";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";

export interface DocumentVisitsExportArgs {
  organizationId: OrganizationId;
  organizationTimezone: string | null;
  actor: ApiActor;
}

async function getDocumentVisitsExportCore(
  request: NextRequest,
  context: DocumentVisitsExportArgs,
  params: { documentId: string },
) {
  const search = request.nextUrl.searchParams;
  const { format, timezone, columns } = parseExportRequest(
    search,
    DOC_VISITS_ALL_COLS,
    context.organizationTimezone,
  );

  // Accept the v1 list aliases and the dashboard's table keys, parsed with the
  // same zoned rules as the list.
  const since =
    readIsoDate(search, "since", timezone, "start") ??
    readIsoDate(
      search,
      QUERY_KEYS.documentVisits.createdFrom,
      timezone,
      "start",
    );
  const until =
    readIsoDate(search, "until", timezone, "end") ??
    readIsoDate(search, QUERY_KEYS.documentVisits.createdTo, timezone, "end");
  assertExportRange(since, until);

  const verifiedOnly =
    readVerifiedOnly(search) ||
    (readBooleanParam(search, "verifiedOnly") ?? false);
  const viewer = readViewerFilter(search);
  const downloadedOnly =
    readBooleanParam(search, QUERY_KEYS.documentVisits.downloaded) ??
    readBooleanParam(search, "downloadedOnly") ??
    false;
  const agreementOnly =
    readBooleanParam(search, QUERY_KEYS.documentVisits.agreement) ?? false;
  const internalOnly =
    readBooleanParam(search, QUERY_KEYS.documentVisits.internal) ?? false;

  const actor = context.actor;
  const dataroomId = await assertScopedDocumentRoom({
    organizationId: context.organizationId,
    documentId: params.documentId,
    searchParams: search,
    actor,
  });
  const { dataRoomIds, denied } = resolveDocumentVisitRooms(actor, dataroomId);
  if (denied) {
    throw new ApiError({ code: "not_found", message: "Document not found" });
  }

  const excluded = await excludedRoomIds(actor);
  const {
    items: visits,
    truncated,
    total,
  } = await paginateExportCursor<DocumentVisit, VisitCursor>(
    (cursor, perPage) =>
      getDocumentVisits({
        documentId: params.documentId,
        organizationId: context.organizationId,
        ...(cursor ? { cursor } : {}),
        ...(dataRoomIds?.length ? { dataRoomIds } : {}),
        page: 1,
        perPage,
        since,
        until,
        verifiedOnly,
        viewer,
        downloadedOnly,
        agreementOnly,
        internalOnly,
        excludedDataRoomIds: excluded,
      }).then((r) => ({
        items: r.visits,
        total: r.total,
        nextCursor: r.cursor,
      })),
  );

  return exportRows({
    translate: await serverMsgTranslator(),
    format,
    timezone,
    columns,
    rows: visits,
    truncated,
    totalRows: total,
    build: visitsExport,
    filename: visitsFilename(format, {
      documentName: visits[0]?.name ?? null,
    }),
  });
}

export async function getDocumentVisitsExportV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  // Room-narrowed keys are supported by the core's room resolution; a
  // link-scoped key is not (use the link visits endpoint).
  assertNotLinkScoped(actor, "Not found");
  const args = {
    organizationId: context.organizationId,
    userId: asUserId(actor.userId),
    role: actor.role,
  };
  const documentId = routeParam(params, "id");
  await resolveDocumentForAccess(args, documentId);
  return getDocumentVisitsExportCore(
    request,
    {
      organizationId: context.organizationId,
      organizationTimezone: context.organization.timezone,
      actor,
    },
    { documentId },
  );
}
