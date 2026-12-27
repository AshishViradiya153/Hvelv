"use client";

import { useSessionContext } from "@/features/auth";

import { usePinnedItems } from "./usePinnedItems";

const PINNED_GROUPS_KEY_PREFIX = "Hvelv:pinned-dataroom-groups:";

function getPinnedGroupsStorageKey(
  userId: string,
  organizationSlug: string,
  dataRoomId: string,
): string {
  return `${PINNED_GROUPS_KEY_PREFIX}${userId}:${organizationSlug}:${dataRoomId}`;
}

export function usePinnedGroups(
  organizationSlug: string | undefined,
  dataRoomId: string | undefined,
) {
  // User-scoped: pins must never surface across principals on a shared browser.
  const { session } = useSessionContext();
  const userId = session?.user.id;
  const storageKey =
    organizationSlug && dataRoomId && userId
      ? getPinnedGroupsStorageKey(userId, organizationSlug, dataRoomId)
      : `${PINNED_GROUPS_KEY_PREFIX}__disabled__`;

  const {
    pinnedEntries,
    hasPinnedEntries,
    isPinned,
    togglePin,
    updatePinnedName,
    unpin,
  } = usePinnedItems(
    storageKey,
    Boolean(organizationSlug && dataRoomId && userId),
  );

  return {
    pinnedGroups: pinnedEntries,
    hasPinnedGroups: hasPinnedEntries,
    isPinned,
    togglePinGroup: togglePin,
    updatePinnedGroupName: updatePinnedName,
    unpinGroup: unpin,
  };
}
