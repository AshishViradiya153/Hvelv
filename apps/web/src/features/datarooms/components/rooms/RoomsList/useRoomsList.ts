"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import { useListFilters, type ListValueFilter } from "@/features/content";
import { usePinnedRooms } from "@/features/datarooms/hooks/pins/usePinnedRooms";
import type { Room } from "@/features/datarooms/hooks/rooms/useRooms";
import { useMemberOptions } from "@/features/organization";
import { useAssignTagsFlow } from "@/features/tags";
import { roomUrlBySlug } from "@/lib/utils/routes/dataroomRoutes";

export function useRoomsList(
  datarooms: Room[],
  organizationSlug: string,
  ownerId: string | null = null,
  onOwnerChange?: (ownerId: string | null) => void,
  organizationId?: string,
) {
  const { t } = useLingui();
  const router = useRouter();
  const assignTagsFlow = useAssignTagsFlow(organizationSlug);
  const { isPinned, togglePinRoom, updatePinnedRoomName, unpinRoom } =
    usePinnedRooms(organizationSlug);
  const [isRenameOpen, setRenameOpen] = useState(false);
  const [dataroomToRename, setDataroomToRename] = useState<Room | null>(null);
  const [isArchiveOpen, setArchiveOpen] = useState(false);
  const [roomToArchive, setRoomToArchive] = useState<Room | null>(null);

  const tagOptions = assignTagsFlow.tagOptions;
  const filters = useListFilters(datarooms, tagOptions, "datarooms-view-mode");
  const { members } = useMemberOptions({
    organizationSlug,
    organizationId,
    all: true,
  });

  const ownerController: ListValueFilter = {
    value: ownerId ?? undefined,
    isActive: Boolean(ownerId),
    set: (next) => onOwnerChange?.(next),
    clear: () => onOwnerChange?.(null),
  };

  const aggregateCounts = useMemo(
    () =>
      datarooms.reduce(
        (acc, dataroom) => {
          acc.documents += dataroom.documentCount;
          acc.folders += dataroom.folderCount;
          return acc;
        },
        { documents: 0, folders: 0 },
      ),
    [datarooms],
  );

  const openDataroom = useCallback(
    (dataroomId: string) => {
      router.push(roomUrlBySlug(organizationSlug, dataroomId));
    },
    [organizationSlug, router],
  );

  const openAssignTagsDialog = useCallback(
    (dr: Room) => {
      const name = dr.name;
      void assignTagsFlow.openSingle({
        contentType: "dataroom",
        id: dr.id,
        itemLabel: name,
        title: t`Tags - ${name}`,
        description: t`Choose which tags apply to this data room.`,
      });
    },
    [assignTagsFlow, t],
  );

  return {
    ...filters,
    members,
    assignTagsFlow,
    isPinned,
    togglePinRoom,
    updatePinnedRoomName,
    unpinRoom,
    isRenameOpen,
    setRenameOpen,
    dataroomToRename,
    setDataroomToRename,
    isArchiveOpen,
    setArchiveOpen,
    roomToArchive,
    setRoomToArchive,
    aggregateCounts,
    ownerController,
    securityLevel: t`High`,
    openDataroom,
    openAssignTagsDialog,
  };
}
