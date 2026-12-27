"use client";

import { useSessionContext } from "@/features/auth";

import { usePinnedItems } from "./usePinnedItems";

const PINNED_DATAROOMS_KEY_PREFIX = "Hvelv:pinned-datarooms:";

function pinnedRoomsStorageKey(
  userId: string,
  organizationSlug: string,
): string {
  return `${PINNED_DATAROOMS_KEY_PREFIX}${userId}:${organizationSlug}`;
}

export function usePinnedRooms(organizationSlug: string | undefined) {
  // User-scoped: pins must never surface across principals on a shared browser.
  const { session } = useSessionContext();
  const userId = session?.user.id;
  const storageKey =
    organizationSlug && userId
      ? pinnedRoomsStorageKey(userId, organizationSlug)
      : `${PINNED_DATAROOMS_KEY_PREFIX}__disabled__`;

  const {
    pinnedEntries,
    hasPinnedEntries,
    isPinned,
    togglePin,
    updatePinnedName,
    unpin,
  } = usePinnedItems(storageKey, Boolean(organizationSlug && userId));

  return {
    pinnedRooms: pinnedEntries,
    hasPinnedRooms: hasPinnedEntries,
    isPinned,
    togglePinRoom: togglePin,
    updatePinnedRoomName: updatePinnedName,
    unpinRoom: unpin,
  };
}
