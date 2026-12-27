"use client";

import type { Room } from "@/features/datarooms/hooks/rooms/useRooms";
import { AttachedTagChips, type TagOption } from "@/features/tags";

import { DataroomCardContent } from "./DataroomCardContent";
import { RoomActionsMenu } from "./RoomActionsMenu";

export interface DataroomListRowProps {
  dataroom: Room;
  pinned: boolean;
  roomTags: TagOption[];
  filterTagIdSet: Set<string>;
  onOpen: () => void;
  onTagToggle: (tagId: string) => void;
  onRename: () => void;
  onAssignTags: () => void;
  onTogglePin: () => void;
  onArchive: () => void;
  isArchivedTab: boolean;
  canManage: boolean;
}

export function DataroomListRow({
  dataroom,
  pinned,
  roomTags,
  filterTagIdSet,
  onOpen,
  onTagToggle,
  onRename,
  onAssignTags,
  onTogglePin,
  onArchive,
  isArchivedTab,
  canManage,
}: DataroomListRowProps) {
  return (
    <li>
      <div className="focus-within:bg-muted/30 hover:bg-muted/30 flex w-full flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-left transition-colors">
        <div
          role="button"
          tabIndex={0}
          onClick={onOpen}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onOpen();
            }
          }}
          className="group/open focus-visible:ring-primary/40 flex min-w-0 flex-1 basis-0 cursor-pointer items-center gap-3 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-inset"
        >
          <DataroomCardContent
            dataroom={dataroom}
            pinned={pinned}
            variant="list"
          />
        </div>
        <AttachedTagChips
          tags={roomTags}
          activeTagIds={filterTagIdSet}
          onToggle={onTagToggle}
          className="hidden lg:flex"
        />
        <RoomActionsMenu
          pinned={pinned}
          isArchivedTab={isArchivedTab}
          canManage={canManage}
          onRename={onRename}
          onAssignTags={onAssignTags}
          onTogglePin={onTogglePin}
          onArchive={onArchive}
        />
        <AttachedTagChips
          tags={roomTags}
          activeTagIds={filterTagIdSet}
          onToggle={onTagToggle}
          className="w-full basis-full lg:hidden"
        />
      </div>
    </li>
  );
}
