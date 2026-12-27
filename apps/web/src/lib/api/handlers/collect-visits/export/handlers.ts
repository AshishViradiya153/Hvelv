import { db, type MemberRole } from "@hvelv/db";

import { type VisitCursor } from "@/features/analytics/server/queries/visits/visitCursor";
import {
  getCollectVisits,
  type CollectVisit,
} from "@/features/analytics/server/queries/visits/visitors/getCollectVisits";
import {
  collectVisitsExport,
  collectVisitsFilename,
} from "@/features/content/server/exports/collectVisitsExport";
import {
  assertExportRange,
  exportRows,
  paginateExport,
  paginateExportCursor,
  parseExportRequest,
  readIsoDate,
} from "@/features/content/server/exports/exportQuery";
import { ALL_COLS } from "@/features/content/shared/exports/columns/collectVisitsColumns";
import { EXPORT_MAX_ROWS } from "@/features/content/shared/exports/exportColumns";
import {
  readVerifiedOnly,
  readViewerFilter,
} from "@/features/content/shared/tables/params/tableParams";

import "server-only";

import { NextRequest } from "next/server";

import { asDataroomId, asLinkId } from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import {
  excludedRoomIds,
  getNodeDataRoomId,
  roomVisibleToActor,
} from "@/lib/api/roomExclusion";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { cvVerifiedKey } from "@/lib/constants/tableQueryKeys";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { tryParseColumnSortParam } from "@/lib/parsers/columnSortParam";

type LinkOptions = Record<string, string | string[]> & { linkId: string };

export interface CollectExportArgs {
  organizationId: string;
  userId: string;
  role: MemberRole;
  organizationTimezone: string | null;
  linkIds: readonly string[] | null | undefined;
  dataroomIds: readonly string[] | null | undefined;
}

async function exportCollectVisits(
  request: NextRequest,
  context: CollectExportArgs,
  linkId?: string,
) {
  const search = request.nextUrl.searchParams;
  const { format, timezone, columns } = parseExportRequest(
    search,
    ALL_COLS,
    context.organizationTimezone,
  );

  const since = readIsoDate(search, "since", timezone, "start");
  const until = readIsoDate(search, "until", timezone, "end");
  assertExportRange(since, until);
  // The org-wide export also honors ?linkId (the link door passes it in).
  const linkIdFilter = linkId ?? (search.get("linkId")?.trim() || undefined);

  // Both sorts the table offers are database-orderable, so the file can hold
  // the rows in the order the screen shows them.
  const sort = search.get("sort")?.trim() || undefined;

  const excludedIds = await excludedRoomIds({
    userId: context.userId,
    scope: contentScopeForRole(context.role),
  });

  const sharedFilters = {
    organizationId: context.organizationId,
    excludedDataRoomIds: excludedIds,
    ownOnlyUserId: undefined,
    linkId: linkIdFilter,
    since,
    until,
    // The link table uses a per-link verified key.
    verifiedOnly: readVerifiedOnly(search, cvVerifiedKey(linkIdFilter)),
    viewer: readViewerFilter(search),
    // The export loop owns its offset window; the list wall is 10k.
    offsetCap: EXPORT_MAX_ROWS,
  };
  // Keyset snapshots are only defined for the default descending order;
  // any other screen sort keeps the offset loop (documented drift risk).
  const sortItems = tryParseColumnSortParam(sort);
  const keysetEligible =
    !sortItems?.length ||
    (sortItems.length === 1 &&
      sortItems[0]?.id === "viewedAt" &&
      sortItems[0].desc);
  const {
    items: visits,
    truncated,
    total,
  } = keysetEligible
    ? await paginateExportCursor<CollectVisit, VisitCursor>((cursor, perPage) =>
        getCollectVisits({
          ...sharedFilters,
          page: 1,
          perPage,
          // The loop pins the first page's total; follow pages skip the count.
          includeTotal: cursor === undefined,
          ...(cursor ? { cursor } : {}),
        }).then((r) => ({
          items: r.visits,
          total: r.total,
          nextCursor: r.cursor,
        })),
      )
    : await paginateExport((page, perPage) =>
        getCollectVisits({
          ...sharedFilters,
          page,
          perPage,
          sort,
          // The loop pins the first page's total; follow pages skip the count.
          includeTotal: page === 1,
        }).then((r) => ({ items: r.visits, total: r.total })),
      );

  return exportRows({
    translate: await serverMsgTranslator(),
    format,
    timezone,
    columns,
    rows: visits,
    truncated,
    totalRows: total,
    build: collectVisitsExport,
    filename: collectVisitsFilename(format, { linkId: linkIdFilter }),
  });
}

async function getCollectVisitsExportCore(
  request: NextRequest,
  context: CollectExportArgs,
) {
  return exportCollectVisits(request, context);
}

function bearerExportArgs(context: ApiKeyContext): CollectExportArgs {
  const actor = actorFromApiKey(context);
  return {
    organizationId: context.organizationId,
    userId: actor.userId,
    role: actor.role,
    organizationTimezone: context.organization.timezone,
    linkIds: actor.linkIds,
    dataroomIds: actor.dataroomIds,
  };
}

export async function getCollectVisitsExportV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  assertOrgScoped(actorFromApiKey(context));
  return getCollectVisitsExportCore(request, bearerExportArgs(context));
}

async function getLinkCollectVisitsExportCore(
  request: NextRequest,
  context: CollectExportArgs,
  params: LinkOptions,
) {
  const link = await db.query.Link.findFirst({
    columns: {
      id: true,
      dataRoomId: true,
      documentId: true,
      fileRequestDataRoomNodeId: true,
    },
    where: {
      id: params.linkId,
      organizationId: context.organizationId,
      linkType: "FILE_REQUEST_LINK",
      isArchived: false,
    },
  });
  if (!link) {
    throw new ApiError({
      code: "not_found",
      message: "Collect link not found",
    });
  }
  let destRoomId = link.dataRoomId;
  if (!destRoomId && link.fileRequestDataRoomNodeId) {
    destRoomId = await getNodeDataRoomId(link.fileRequestDataRoomNodeId);
  }
  const visible = destRoomId
    ? await roomVisibleToActor(destRoomId, {
        userId: context.userId,
        scope: contentScopeForRole(context.role),
      })
    : link.documentId
      ? await assertDocumentAccess(context.organizationId, link.documentId, {
          userId: context.userId,
          scope: contentScopeForRole(context.role),
        })
          .then(() => true)
          .catch(() => false)
      : true;
  if (
    !visible ||
    (context.linkIds && !context.linkIds.includes(asLinkId(link.id))) ||
    (context.dataroomIds &&
      destRoomId &&
      !context.dataroomIds.includes(asDataroomId(destRoomId)))
  ) {
    throw new ApiError({
      code: "not_found",
      message: "Collect link not found",
    });
  }

  return exportCollectVisits(request, context, params.linkId);
}

export async function getLinkCollectVisitsExportV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return getLinkCollectVisitsExportCore(request, bearerExportArgs(context), {
    ...params,
    linkId: routeParam(params, "id"),
  });
}
