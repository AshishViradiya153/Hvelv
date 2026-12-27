import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  and,
  db,
  desc,
  eq,
  inArray,
  isNull,
  ne,
  notInArray,
  sql,
} from "@hvelv/db";
import { BulkDownloadArchive } from "@hvelv/db/schema";

import {
  actorFromApiKey,
  type ApiActor,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import {
  hasDownloadPermission,
  toDownloadJson,
  type DownloadJsonRow,
  type DownloadRow,
} from "@/features/viewer/server/downloads/request/canAccessDownload";
import { teamRowDenial } from "@/features/viewer/server/downloads/request/teamRowAccess";
import {
  cursorPageInfo,
  decodeCursor,
  encodeCursor,
  keysetCondition,
  resolveForwardCursorInput,
} from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import {
  bulkDeleteDownloadsCore,
  cancelDownloadCore,
  deleteDownloadCore,
  downloadUrlCore,
  extendDownloadCore,
  getDownloadCore,
  retryDownloadCore,
  revokeDownloadCore,
  type DownloadActorArgs,
} from "@/lib/api/handlers/downloads/handlers";
import { downloadsQuerySchema } from "@/lib/api/handlers/downloads/schema";
import { excludedRoomIds } from "@/lib/api/roomExclusion";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { actorScopeFields, buildCursorScope } from "@/lib/api/scopedCursor";
import { stripLocatorParams } from "@/lib/api/v1Resource";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

type DownloadCore = (
  request: NextRequest,
  args: DownloadActorArgs,
  params: RouteParams,
) => Promise<unknown>;

/** Bearer actor args (no session fabrication); narrowing is enforced by
 *  `assertDownloadNarrowing` + the core's own owner/visibility gates. */
function actorArgsFromApiKey(context: ApiKeyContext): DownloadActorArgs {
  const actor = actorFromApiKey(context);
  return {
    organizationId: context.organizationId,
    userId: actor.userId,
    userEmail: context.userEmail,
    role: actor.role,
    organizationMetadata: context.organization.metadata,
  };
}

async function assertDownloadNarrowing(
  actor: ApiActor,
  id: string,
): Promise<void> {
  if (!actor.dataroomIds && !actor.linkIds) return;
  const [row] = await db
    .select({
      organizationId: BulkDownloadArchive.organizationId,
      requesterType: BulkDownloadArchive.requesterType,
      requestedBy: BulkDownloadArchive.requestedBy,
      dataroomId: BulkDownloadArchive.dataroomId,
      scopeType: BulkDownloadArchive.scopeType,
      linkId: BulkDownloadArchive.linkId,
    })
    .from(BulkDownloadArchive)
    .where(
      and(
        eq(BulkDownloadArchive.id, id),
        eq(BulkDownloadArchive.organizationId, actor.organizationId),
      ),
    )
    .limit(1);
  if (!row) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  const denial = teamRowDenial(
    row,
    {
      organizationId: actor.organizationId,
      userId: actor.userId,
      scope: actor.scope,
    },
    { allowRoomlessPersonal: true },
  );
  if (denial) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
}

export async function listDownloadsV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  const urlParams = request.nextUrl.searchParams;
  const query = downloadsQuerySchema.parse(
    stripLocatorParams(Object.fromEntries(urlParams)),
  );
  const dataroomId = query["dataroomId"] ?? null;
  if (
    dataroomId &&
    actor.dataroomIds &&
    !actor.dataroomIds.includes(dataroomId)
  ) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  const personalSpace = query.space === "personal";
  const allSpaces = query.space === "all";
  const narrowed = Boolean(actor.dataroomIds || actor.linkIds);
  const mine = narrowed || query.mine === "1";
  const limit = query.limit;
  const sortKey = buildCursorScope("downloads:v1", {
    ...actorScopeFields(actor),
    dataroomId: dataroomId ?? null,
    // "all" gets its own scope; org/personal keep their legacy fields so
    // in-flight cursors stay valid across deploys.
    ...(allSpaces ? { space: "all" as const } : { personalSpace }),
    mine,
  });
  const cursorInput = resolveForwardCursorInput(query);
  const cursor = decodeCursor(sortKey, cursorInput, "date");
  const excluded = await excludedRoomIds(actor);

  const where = andAll(
    eq(BulkDownloadArchive.organizationId, actor.organizationId),
    orAll(
      ne(BulkDownloadArchive.requesterType, "VIEWER"),
      isNull(BulkDownloadArchive.requesterType),
    ),
    // Contacts exports are analytics artifacts: hide them from principals
    // that could not mint their download URL.
    ...(hasDownloadPermission(actor.role, "CONTACTS_EXPORT")
      ? []
      : [
          orAll(
            isNull(BulkDownloadArchive.scopeType),
            ne(BulkDownloadArchive.scopeType, "CONTACTS_EXPORT"),
          ),
        ]),
    ...(dataroomId ? [eq(BulkDownloadArchive.dataroomId, dataroomId)] : []),
    // Same narrowing as the detail guard: key-scoped rooms/links, while an
    // owned personal row (no room) stays visible.
    ...(actor.linkIds
      ? [inArray(BulkDownloadArchive.linkId, actor.linkIds)]
      : actor.dataroomIds
        ? [
            orAll(
              inArray(BulkDownloadArchive.dataroomId, actor.dataroomIds),
              // Room-less rows only when they are the caller's personal
              // artifacts (mirrors assertDownloadNarrowing).
              andAll(
                isNull(BulkDownloadArchive.dataroomId),
                eq(BulkDownloadArchive.requestedBy, actor.userId),
                sql`${BulkDownloadArchive.scopeType} LIKE 'PERSONAL%'`,
              ),
            ),
          ]
        : []),
    ...(personalSpace
      ? [
          eq(BulkDownloadArchive.requestedBy, actor.userId),
          sql`${BulkDownloadArchive.scopeType} LIKE 'PERSONAL%'`,
          // Personal artifacts are roomless; a room-attached row is org
          // content and must not ride the personal exemption.
          isNull(BulkDownloadArchive.dataroomId),
        ]
      : allSpaces
        ? [
            // Personal rows are always own-only; org rows follow the
            orAll(
              andAll(
                sql`${BulkDownloadArchive.scopeType} LIKE 'PERSONAL%'`,
                eq(BulkDownloadArchive.requestedBy, actor.userId),
                isNull(BulkDownloadArchive.dataroomId),
              ),
              andAll(
                orAll(
                  isNull(BulkDownloadArchive.scopeType),
                  sql`${BulkDownloadArchive.scopeType} NOT LIKE 'PERSONAL%'`,
                ),
                ...(mine
                  ? [eq(BulkDownloadArchive.requestedBy, actor.userId)]
                  : []),
              ),
            ),
          ]
        : [
            orAll(
              isNull(BulkDownloadArchive.scopeType),
              sql`${BulkDownloadArchive.scopeType} NOT LIKE 'PERSONAL%'`,
            ),
          ]),
    ...(personalSpace || allSpaces
      ? []
      : mine
        ? [eq(BulkDownloadArchive.requestedBy, actor.userId)]
        : []),
    ...(excluded.length > 0
      ? [
          orAll(
            isNull(BulkDownloadArchive.dataroomId),
            notInArray(BulkDownloadArchive.dataroomId, excluded),
          ),
        ]
      : []),
    ...(cursor
      ? [
          keysetCondition(
            BulkDownloadArchive.createdAt,
            BulkDownloadArchive.id,
            cursor,
            "desc",
          ),
        ]
      : []),
  );

  // The select is the list DTO plus the two fields the mapping reads; casting
  // it to the full DownloadRow would hide a future missing column.
  type DownloadListRow = DownloadJsonRow &
    Pick<DownloadRow, "requestedBy" | "scopeType">;
  const rows: DownloadListRow[] = await db
    .select({
      id: BulkDownloadArchive.id,
      organizationId: BulkDownloadArchive.organizationId,
      status: BulkDownloadArchive.status,
      requestedBy: BulkDownloadArchive.requestedBy,
      requesterType: BulkDownloadArchive.requesterType,
      scopeType: BulkDownloadArchive.scopeType,
      dataroomId: BulkDownloadArchive.dataroomId,
      zipFileName: BulkDownloadArchive.zipFileName,
      fileCount: BulkDownloadArchive.fileCount,
      processedItems: BulkDownloadArchive.processedItems,
      totalItems: BulkDownloadArchive.totalItems,
      progressPct: BulkDownloadArchive.progressPct,
      artifactExpiresAt: BulkDownloadArchive.artifactExpiresAt,
      accessExpiresAt: BulkDownloadArchive.accessExpiresAt,
      createdAt: BulkDownloadArchive.createdAt,
      failureCode: BulkDownloadArchive.failureCode,
    })
    .from(BulkDownloadArchive)
    .where(where)
    .orderBy(desc(BulkDownloadArchive.createdAt), desc(BulkDownloadArchive.id))
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const last = page[page.length - 1];
  const nextCursor =
    hasMore && last
      ? encodeCursor(sortKey, { at: last.createdAt, id: last.id })
      : null;
  return NextResponse.json({
    data: page.map((r) => ({
      ...toDownloadJson(r),
      isOwner: r.requestedBy === actor.userId,
      isPersonal: (r.scopeType ?? "").startsWith("PERSONAL"),
    })),
    pagination: {
      nextCursor,
      prevCursor: null,
      hasMore,
      direction: "forward" as const,
    },
    pageInfo: cursorPageInfo(nextCursor, null),
  });
}

async function guarded(
  core: DownloadCore,
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  await assertDownloadNarrowing(
    actorFromApiKey(context),
    routeParam(params, "id"),
  );
  return NextResponse.json({
    data: await core(request, actorArgsFromApiKey(context), params),
  });
}

export function getDownloadV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return guarded(getDownloadCore, request, context, params);
}

export function downloadUrlV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return guarded(downloadUrlCore, request, context, params);
}

export function cancelDownloadV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return guarded(cancelDownloadCore, request, context, params);
}

export function extendDownloadV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return guarded(extendDownloadCore, request, context, params);
}

export function retryDownloadV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return guarded(retryDownloadCore, request, context, params);
}

export function revokeDownloadV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return guarded(revokeDownloadCore, request, context, params);
}

export function deleteDownloadV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return guarded(deleteDownloadCore, request, context, params);
}

export async function bulkDeleteDownloadsV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  if (actor.dataroomIds || actor.linkIds) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  return NextResponse.json({
    data: await bulkDeleteDownloadsCore(
      request,
      actorArgsFromApiKey(context),
      {},
    ),
  });
}
