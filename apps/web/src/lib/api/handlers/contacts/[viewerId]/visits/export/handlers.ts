import { contentScopeForRole, isAdmin } from "@/features/auth/shared/roles";
import {
  contactVisitsExport,
  contactVisitsFilename,
  type ContactMeta,
} from "@/features/content/server/exports/contactVisitsExport";
import { durationExportRefusal } from "@/features/content/server/exports/contactVisitsExportGate";
import {
  assertExportRange,
  exportRows,
  paginateExport,
  paginateExportCursor,
  parseExportRequest,
  readIsoDate,
} from "@/features/content/server/exports/exportQuery";
import { getViewer } from "@/features/content/server/queries/viewers/viewer";
import {
  getViewerVisits,
  type ViewerVisit,
} from "@/features/content/server/queries/viewers/viewerVisits";
import { ALL_COLS as CONTACT_VISITS_ALL_COLS } from "@/features/content/shared/exports/columns/contactVisitsColumns";
import { EXPORT_MAX_ROWS } from "@/features/content/shared/exports/exportColumns";
import { parseContentNameFilterParam } from "@/features/content/shared/filters/contactVisits";

import "server-only";

import { NextRequest } from "next/server";
import { msg } from "@lingui/core/macro";

import { db } from "@hvelv/db";

import type { ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import {
  bearerContactsArgs,
  type ContactsExportArgs,
} from "@/lib/api/handlers/contacts/shared/contactsExportArgs";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { tryParseColumnSortParam } from "@/lib/parsers/columnSortParam";

async function getViewerVisitsExportCore(
  request: NextRequest,
  context: ContactsExportArgs,
  params: { viewerId: string },
) {
  const search = request.nextUrl.searchParams;
  const { format, timezone, columns } = parseExportRequest(
    search,
    CONTACT_VISITS_ALL_COLS,
    context.organizationTimezone,
  );

  const since = readIsoDate(search, "since", timezone, "start");
  const until = readIsoDate(search, "until", timezone, "end");
  assertExportRange(since, until);

  const contentName = parseContentNameFilterParam(search, "contentName");
  const sort = search.get("sort")?.trim() || undefined;

  const viewerRow = await db.query.Viewer.findFirst({
    where: { id: params.viewerId, organizationId: context.organizationId },
    columns: {
      id: true,
      email: true,
    },
    with: {
      Views: {
        columns: { viewerName: true },
        // Same rule as the canonical viewer read: archived views don't name.
        where: { isArchived: false },
        orderBy: { viewedAt: "desc" },
        limit: 1,
      },
    },
  });

  if (!viewerRow) {
    throw new ApiError({
      code: "not_found",
      message: "Contact not found",
    });
  }

  if (!isAdmin(context.role)) {
    const accessible = await getViewer({
      viewerId: params.viewerId,
      organizationId: context.organizationId,
      callerUserId: context.userId,
      callerScope: contentScopeForRole(context.role),
    });
    if (!accessible) {
      throw new ApiError({ code: "not_found", message: "Contact not found" });
    }
  }

  const contact: ContactMeta = {
    viewerId: params.viewerId,
    email: viewerRow.email,
    name: viewerRow.Views[0]?.viewerName ?? null,
  };

  const needDurations =
    columns.includes("viewDuration") || columns.includes("viewDurationTotalMs");

  // Page through at the service bound (100/page): asking for EXPORT_MAX_ROWS
  // in one call silently returned only the first clamped page.
  const durationsState = { incomplete: false, sortTruncated: false };
  const readPage = async (
    cursor: string | undefined,
    perPage: number,
    page: number,
  ) => {
    const result = await getViewerVisits({
      viewerId: params.viewerId,
      organizationId: context.organizationId,
      callerUserId: context.userId,
      callerMemberRole: context.role,
      callerScope: contentScopeForRole(context.role),
      page,
      perPage,
      contentName,
      since,
      until,
      sort,
      includeDurations: needDurations,
      throwOnError: true,
      offsetCap: EXPORT_MAX_ROWS,
      // Duration columns may read the export's own row budget of views.
      maxViewIds: EXPORT_MAX_ROWS,
      // The loop pins the first page's total; follow pages skip the count.
      includeTotal: page === 1 && cursor === undefined,
      ...(cursor ? { cursor } : {}),
    });
    if (result.durationsIncomplete) durationsState.incomplete = true;
    if (result.durationSortTruncated) durationsState.sortTruncated = true;
    return result;
  };
  // Keyset only exists for the default visit order; other sorts keep the
  // offset loop (their order is not a keyset).
  const sortItems = tryParseColumnSortParam(sort);
  // Same first-descriptor rule as the visits query.
  const sortByDuration = sortItems?.[0]?.id === "viewDurationTotal";
  const keysetEligible =
    !sortItems?.length ||
    (sortItems.length === 1 &&
      sortItems[0]?.id === "viewCount" &&
      sortItems[0].desc);
  const exported = keysetEligible
    ? await paginateExportCursor<ViewerVisit, string>((cursor, perPage) =>
        readPage(cursor, perPage, 1).then((result) => ({
          items: result.visits,
          total: result.total,
          nextCursor: result.nextCursor,
        })),
      )
    : await paginateExport((page, perPage) =>
        readPage(undefined, perPage, page).then((result) => ({
          items: result.visits,
          total: result.total,
        })),
      );
  const durationRefusal = durationExportRefusal({
    needDurations,
    sortByDuration,
    durationsIncomplete: durationsState.incomplete,
    durationSortTruncated: durationsState.sortTruncated,
  });
  if (durationRefusal === "duration_sort_truncated") {
    throw new ApiError({
      code: "unprocessable_entity",
      message: (await serverMsgTranslator())(
        msg`Too many visits to sort by duration. Narrow the date range or exclude the duration sort.`,
      ),
    });
  }
  if (durationRefusal === "durations_incomplete") {
    throw new ApiError({
      code: "unprocessable_entity",
      message: (await serverMsgTranslator())(
        msg`Duration data is unavailable for this contact: it has more visits in this range than one export can measure. Narrow the date range or exclude duration columns and sort.`,
      ),
    });
  }

  const viewerLabel =
    (contact.name || contact.email || contact.viewerId || "").trim() ||
    undefined;

  return exportRows({
    translate: await serverMsgTranslator(),
    format,
    timezone,
    columns,
    rows: exported.items,
    truncated: exported.truncated,
    totalRows: exported.total,
    build: (rows, exportOptions) =>
      contactVisitsExport(rows, exportOptions, contact),
    filename: contactVisitsFilename(format, { viewerLabel }),
  });
}

export async function getViewerVisitsExportV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return getViewerVisitsExportCore(request, bearerContactsArgs(context), {
    viewerId: routeParam(params, "viewerId"),
  });
}
