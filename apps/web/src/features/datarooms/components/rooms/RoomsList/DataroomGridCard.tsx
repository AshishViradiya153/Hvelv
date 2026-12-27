"use client";

import type { Room } from "@/features/datarooms/hooks/rooms/useRooms";
import { AttachedTagChips, type TagOption } from "@/features/tags";

import { DataroomCardContent } from "./DataroomCardContent";
import { RoomActionsMenu } from "./RoomActionsMenu";

export interface DataroomGridCardProps {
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

export function DataroomGridCard({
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
}: DataroomGridCardProps) {
  return (
    <div className="border-border hover:bg-muted/30 group flex flex-col rounded-lg border p-4 transition-colors">
      <div className="flex min-w-0 items-start gap-3">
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
          className="group/open focus-visible:ring-primary/40 flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-inset"
        >
          <DataroomCardContent
            dataroom={dataroom}
            pinned={pinned}
            variant="grid"
          />
        </div>
        <RoomActionsMenu
          pinned={pinned}
          isArchivedTab={isArchivedTab}
          canManage={canManage}
          onRename={onRename}
          onAssignTags={onAssignTags}
          onTogglePin={onTogglePin}
          onArchive={onArchive}
        />
      </div>
      <AttachedTagChips
        tags={roomTags}
        activeTagIds={filterTagIdSet}
        onToggle={onTagToggle}
        className="mt-3"
      />
    </div>
  );
}
