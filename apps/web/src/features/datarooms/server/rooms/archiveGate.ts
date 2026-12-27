import "server-only";

import { ApiError } from "@/lib/api/errors";

type RoomArchive = {
  isArchived: boolean;
};

export function roomIsArchived(room: RoomArchive | null | undefined): boolean {
  return room?.isArchived ?? false;
}

/** Queue doors must agree with the fetch door: an archived room's job would
 *  be accepted but every URL mint answers 410. */
export function assertRoomQueueable(room: RoomArchive): void {
  if (room.isArchived) {
    throw new ApiError({
      code: "gone",
      message: "This data room is archived and can no longer be downloaded",
    });
  }
}

/** All fields required: an unloaded one would silently skip its check. */
export type ViewerLinkGate = {
  isArchived: boolean;
  isActive: boolean;
  expiresAt: Date | null;
  domainId: string | null;
  domain: { archived: boolean; verified: boolean } | null;
  dataRoomId: string | null;
  dataRoom: RoomArchive | null;
};

export function guardViewerLink(link: ViewerLinkGate): void {
  // A deactivated link is not viewable. The byte-serving routes already refuse it; the view flow has to
  // refuse it too, or a deactivated link still creates views, sends codes and notifies the owner.
  if (!link.isActive) {
    throw new ApiError({
      code: "not_found",
      message: "Link is no longer available.",
    });
  }

  if (link.isArchived) {
    throw new ApiError({
      code: "not_found",
      message: "Link is no longer available.",
    });
  }

  if (link.expiresAt && new Date(link.expiresAt) < new Date()) {
    throw new ApiError({ code: "not_found", message: "Link has expired." });
  }

  if (link.domainId) {
    // Lapsed verification revokes serving exactly like archived: every
    // byte/download/collect path funnels through this guard.
    if (!link.domain || link.domain.archived || !link.domain.verified) {
      throw new ApiError({
        code: "not_found",
        message: "Link is no longer available.",
      });
    }
  }

  if (link.dataRoomId) {
    if (!link.dataRoom || link.dataRoom.isArchived) {
      throw new ApiError({
        code: "not_found",
        message: "Link is no longer available.",
      });
    }
  }
}

export function linkUnavailable(link: ViewerLinkGate): boolean {
  try {
    guardViewerLink(link);
    return false;
  } catch {
    return true;
  }
}
