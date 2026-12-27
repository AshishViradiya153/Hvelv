import "server-only";

import { db, eq, isNull } from "@hvelv/db";

import { andAll } from "@/lib/db/sqlPredicates";

export type RoomView = {
  id: string;
  viewerId: string | null;
  viewerEmail: string | null;
  viewerName: string | null;
};

/** The room view is the visit; a document view cannot resume the room session. */
export async function loadRoomView(opts: {
  viewId: string | null | undefined;
  linkId: string;
  dataRoomId: string;
}): Promise<RoomView | null> {
  const viewId = opts.viewId;
  if (!viewId) return null;
  return (
    (await db.query.View.findFirst({
      columns: {
        id: true,
        viewerId: true,
        viewerEmail: true,
        viewerName: true,
      },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, viewId),
            eq(t.linkId, opts.linkId),
            eq(t.dataRoomId, opts.dataRoomId),
            eq(t.viewType, "DATAROOM_VIEW"),
            isNull(t.documentId),
            eq(t.isArchived, false),
          ),
      },
    })) ?? null
  );
}

/** A deep-linked document can itself be the room visit when no landing view exists. */
export async function loadDeepLinkRoomSessionView(opts: {
  viewId: string;
  linkId: string;
  dataRoomId: string;
}): Promise<RoomView | null> {
  return (
    (await db.query.View.findFirst({
      columns: {
        id: true,
        viewerId: true,
        viewerEmail: true,
        viewerName: true,
      },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, opts.viewId),
            eq(t.linkId, opts.linkId),
            eq(t.dataRoomId, opts.dataRoomId),
            eq(t.viewType, "DATAROOM_VIEW"),
            eq(t.isArchived, false),
          ),
      },
    })) ?? null
  );
}

/** Downloads use the room visit, never a document view opened from it; never substitute an unrelated
 * "latest" room view (retries would be unstable). */
export async function resolveRoomSessionViewId(opts: {
  viewId: string;
  dataRoomViewId?: string | null | undefined;
  linkId: string;
  dataRoomId: string;
}): Promise<string | null> {
  const candidates = [
    ...new Set(
      [opts.dataRoomViewId, opts.viewId].filter((id): id is string =>
        Boolean(id),
      ),
    ),
  ];
  // Never trust a denormalized room id: validate that it is actually a room
  // visit. A document view id must not be used as a session id.
  for (const candidate of candidates) {
    const room = await loadRoomView({
      viewId: candidate,
      linkId: opts.linkId,
      dataRoomId: opts.dataRoomId,
    });
    if (room) return room.id;
  }
  // A direct DATAROOM_VIEW on a document is itself the visit; prefer its stored id over any "latest" view.
  for (const candidate of candidates) {
    const deepLinkSession = await loadDeepLinkRoomSessionView({
      viewId: candidate,
      linkId: opts.linkId,
      dataRoomId: opts.dataRoomId,
    });
    if (deepLinkSession) return deepLinkSession.id;
  }
  return null;
}
