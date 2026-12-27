import "server-only";

import { assertDateOrder } from "@/features/analytics/server/dataroom/params/dateOrder";
import {
  getDocumentVisits,
  type DocumentVisitSummaries,
} from "@/features/analytics/server/queries/visits/docs/docVisits";
import {
  decodeVisitCursor,
  documentVisitsCursorScope,
  encodeVisitCursor,
  linkVisitsCursorScope,
} from "@/features/analytics/server/queries/visits/visitCursor";
import {
  getLinkVisits,
  type LinkVisits,
} from "@/features/analytics/server/queries/visits/visitors/getLinkVisits";
import type { ApiActor } from "@/features/auth/server";
import { findDocument } from "@/features/documents/server";
import { findLink } from "@/features/links/server";
import { excludedRoomIds } from "@/lib/api/roomExclusion";

import {
  type DocumentVisitsFilters,
  type LinkVisitsFilters,
} from "./analyticsServiceShared";
import { resolveListPageQuery } from "./analyticsTypes";

export async function listLinkVisits(
  actor: ApiActor,
  linkId: string,
  filters: LinkVisitsFilters = {},
): Promise<(LinkVisits & { nextCursor?: string | undefined }) | null> {
  assertDateOrder(filters.since, filters.until, {
    start: "since",
    end: "until",
  });

  const link = await findLink(actor, linkId);
  if (!link) return null;

  const page = resolveListPageQuery(filters);
  const cursorScope = linkVisitsCursorScope({
    organizationId: actor.organizationId,
    linkId,
    since: filters.since,
    until: filters.until,
    verifiedOnly: filters.verifiedOnly ?? false,
    ...(filters.viewer ? { viewer: filters.viewer } : {}),
  });
  const cursor = decodeVisitCursor(filters.cursor, cursorScope);

  const result = await getLinkVisits({
    linkId,
    organizationId: actor.organizationId,
    page: page.page,
    perPage: page.perPage,
    since: filters.since,
    until: filters.until,
    verifiedOnly: filters.verifiedOnly ?? false,
    ...(filters.viewer ? { viewer: filters.viewer } : {}),
    ...(cursor ? { cursor } : {}),
  });
  return {
    ...result,
    ...(result.cursor
      ? { nextCursor: encodeVisitCursor(result.cursor, cursorScope) }
      : {}),
  };
}

export function resolveDocumentVisitRooms(
  actor: Pick<ApiActor, "dataroomIds">,
  dataroomId: string | undefined,
): { dataRoomIds: string[] | undefined; denied: boolean } {
  if (actor.dataroomIds != null) {
    const rooms = dataroomId
      ? actor.dataroomIds.includes(dataroomId)
        ? [dataroomId]
        : []
      : actor.dataroomIds;
    return {
      dataRoomIds: rooms.length ? rooms : undefined,
      denied: rooms.length === 0,
    };
  }
  return {
    dataRoomIds: dataroomId ? [dataroomId] : undefined,
    denied: false,
  };
}

export async function listDocumentVisits(
  actor: ApiActor,
  documentId: string,
  filters: DocumentVisitsFilters = {},
): Promise<
  (DocumentVisitSummaries & { nextCursor?: string | undefined }) | null
> {
  assertDateOrder(filters.since, filters.until, {
    start: "since",
    end: "until",
  });

  // Document visits are cross-link; a link-scoped key must use the link endpoint.
  if (actor.linkIds) return null;

  const doc = await findDocument(actor, documentId);
  if (!doc) return null;

  const { dataRoomIds, denied } = resolveDocumentVisitRooms(
    actor,
    filters.dataroomId,
  );
  if (denied) {
    return { visits: [], total: 0, pageCount: 0, servedPage: 1 };
  }

  const page = resolveListPageQuery(filters);
  const excludedDataRoomIds = await excludedRoomIds(actor);
  const cursorScope = documentVisitsCursorScope({
    organizationId: actor.organizationId,
    userId: actor.userId,
    scope: actor.scope,
    documentId,
    since: filters.since,
    until: filters.until,
    verifiedOnly: filters.verifiedOnly ?? false,
    ...(filters.viewer ? { viewer: filters.viewer } : {}),
    downloadedOnly: filters.downloadedOnly ?? false,
    agreementOnly: filters.agreementOnly ?? false,
    internalOnly: filters.internalOnly ?? false,
    incremental: filters.incremental ?? false,
    ...(dataRoomIds?.length ? { dataRoomIds } : {}),
    ...(excludedDataRoomIds.length ? { excludedDataRoomIds } : {}),
  });
  const cursor = decodeVisitCursor(filters.cursor, cursorScope);

  const result = await getDocumentVisits({
    documentId,
    organizationId: actor.organizationId,
    page: page.page,
    perPage: page.perPage,
    since: filters.since,
    until: filters.until,
    verifiedOnly: filters.verifiedOnly ?? false,
    downloadedOnly: filters.downloadedOnly ?? false,
    agreementOnly: filters.agreementOnly ?? false,
    internalOnly: filters.internalOnly ?? false,
    incremental: filters.incremental ?? false,
    clientList: true,
    excludedDataRoomIds,
    ...(filters.viewer ? { viewer: filters.viewer } : {}),
    ...(cursor ? { cursor } : {}),
    ...(dataRoomIds?.length ? { dataRoomIds } : {}),
  });
  return {
    ...result,
    ...(result.cursor
      ? { nextCursor: encodeVisitCursor(result.cursor, cursorScope) }
      : {}),
  };
}
