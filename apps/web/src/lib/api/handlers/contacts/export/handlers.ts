import {
  contactsExport,
  contactsFilename,
} from "@/features/content/server/exports/contactsExport";
import {
  assertExportRange,
  exportRows,
  parseExportRequest,
  readIsoDate,
} from "@/features/content/server/exports/exportQuery";
import { getViewers } from "@/features/content/server/queries/viewers";
import { ALL_COLS as CONTACTS_ALL_COLS } from "@/features/content/shared/exports/columns/contactsColumns";
import {
  EXPORT_MAX_ROWS,
  NO_EXPORT_DATA_MESSAGE,
} from "@/features/content/shared/exports/exportColumns";
import {
  readTagIds,
  readVerifiedOnly,
  readViewerListFilters,
} from "@/features/content/shared/tables/params/tableParams";

import "server-only";

import { NextRequest } from "next/server";

import type { ApiKeyContext } from "@/features/auth/server/api-key/types";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { ApiError } from "@/lib/api/errors";
import {
  bearerContactsArgs,
  type ContactsExportArgs,
} from "@/lib/api/handlers/contacts/shared/contactsExportArgs";
import { assertValidTagIdParams } from "@/lib/api/placementParams";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { QUERY_KEYS } from "@/lib/constants/tableQueryKeys";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { isUuid } from "@/lib/utils/isUuid";

async function getContactsExportCore(
  request: NextRequest,
  context: ContactsExportArgs,
) {
  const search = request.nextUrl.searchParams;
  const translate = await serverMsgTranslator();
  const { format, timezone, columns } = parseExportRequest(
    search,
    CONTACTS_ALL_COLS,
    context.organizationTimezone,
  );

  const since = readIsoDate(
    search,
    QUERY_KEYS.viewers.createdFrom,
    timezone,
    "start",
  );
  const until = readIsoDate(
    search,
    QUERY_KEYS.viewers.createdTo,
    timezone,
    "end",
  );
  assertExportRange(since, until);

  const isArchived = search.get("isArchived") === "true";
  // Same sort precedence as the viewers list endpoint.
  const sort =
    search.get("viewersSort")?.trim() ||
    search.get("sort")?.trim() ||
    undefined;
  const searchQ = search.get("search") || undefined;
  assertValidTagIdParams(search);
  const tagIds = readTagIds(search);
  const verifiedOnly = readVerifiedOnly(
    search,
    QUERY_KEYS.viewers.verifiedOnly,
  );
  const { downloadedOnly, invited, internal, roomId } =
    readViewerListFilters(search);
  if (roomId && !isUuid(roomId)) {
    // Without this the id reaches the query layer and surfaces as a 404/500.
    throw new ApiError({
      code: "bad_request",
      message: `Invalid roomId filter: ${String(roomId)}`,
    });
  }

  // The room filter must not become a way around room exclusion: a member excluded from a
  // room sees no contact of it in the list, so the export answers the same way.
  if (
    roomId &&
    !(await roomVisibleToActor(roomId, {
      userId: context.userId,
      scope: contentScopeForRole(context.role),
    }))
  ) {
    throw new ApiError({
      code: "no_export_data",
      message: translate(NO_EXPORT_DATA_MESSAGE),
    });
  }

  const lastActivity =
    since || until
      ? { createdFrom: since, createdToExclusive: until }
      : undefined;

  // One bounded snapshot in the requested order: no OFFSET walk, no count,
  // and rows added mid-export cannot shift a later page.
  const exported = await getViewers({
    organizationId: context.organizationId,
    callerUserId: context.userId,
    callerMemberRole: context.role,
    callerScope: contentScopeForRole(context.role),
    isArchived,
    sort,
    search: searchQ,
    tagIds,
    lastActivity,
    verifiedOnly,
    downloadedOnly,
    invited,
    internal,
    roomId,
    scanLimit: EXPORT_MAX_ROWS,
  });

  return exportRows({
    translate,
    format,
    timezone,
    columns,
    rows: exported.viewers,
    truncated: exported.truncated === true,
    // A truncated scan knows only that more rows exist.
    ...(exported.truncated ? {} : { totalRows: exported.total }),
    build: contactsExport,
    filename: contactsFilename(format, { isArchived }),
  });
}

export async function getContactsExportV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  return getContactsExportCore(request, bearerContactsArgs(context));
}
