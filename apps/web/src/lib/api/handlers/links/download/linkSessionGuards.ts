import "server-only";

import { ApiError } from "@/lib/api/errors";

type LinkSessionInput = {
  link: { id: string; linkType: string; dataRoomId: string | null };
  view: { linkId: string | null; dataRoomId: string | null };
};

/** A view may only serve its own link and room: analytics, notifications and webhooks
 * key off the view's room, and a uniform 404 keeps link and session state unobservable. */
export function assertViewLinkSession({ link, view }: LinkSessionInput): void {
  // A room view on a roomless link, or a differing room, is stale. A roomless
  // document view on a non-room link is legacy, not a mismatch.
  const roomMismatch =
    view.dataRoomId !== link.dataRoomId &&
    (view.dataRoomId !== null || link.linkType === "DATAROOM_LINK");

  if (view.linkId !== link.id || roomMismatch) {
    throw new ApiError({ code: "not_found", message: "View not found" });
  }
}
