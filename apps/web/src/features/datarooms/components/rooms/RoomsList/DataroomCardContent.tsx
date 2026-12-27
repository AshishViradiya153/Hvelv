"use client";

import { Plural } from "@lingui/react/macro";

import { LockerIcon } from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { cn } from "@hvelv/ui/lib/utils";

import { CardMetaDate } from "@/components/common/CardMetaDate";
import { PinnedBadge } from "@/features/datarooms/components/PinnedBadge";
import type { Room } from "@/features/datarooms/hooks/rooms/useRooms";

interface DataroomCardContentProps {
  dataroom: Room;
  pinned: boolean;
  variant: "list" | "grid";
}

export function DataroomCardContent({
  dataroom,
  pinned,
  variant,
}: DataroomCardContentProps) {
  const isGrid = variant === "grid";
  const documentCount = dataroom.documentCount;
  const folderCount = dataroom.folderCount;

  return (
    <>
      <span
        className={cn(
          "bg-muted text-muted-foreground flex shrink-0 items-center justify-center rounded-md transition-colors",
          isGrid ? "size-10" : "size-9",
        )}
        aria-hidden
      >
        <LockerIcon className={isGrid ? "h-5 w-5" : "h-4.5 w-4.5"} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-2">
          {isGrid ? (
            <span className="text-foreground line-clamp-2 block text-sm font-medium underline-offset-3 group-hover/open:underline group-hover/open:decoration-dotted">
              {dataroom.name}
            </span>
          ) : (
            <span className="text-foreground block min-w-0 text-sm font-medium underline-offset-3 group-hover/open:underline group-hover/open:decoration-dotted">
              <ScrollText>{dataroom.name}</ScrollText>
            </span>
          )}
          {pinned && <PinnedBadge />}
        </span>
        <span
          className={cn(
            "text-muted-foreground block truncate text-xs",
            isGrid && "mt-1",
          )}
        >
          <Plural value={documentCount} one="# document" other="# documents" />
          <span aria-hidden> · </span>
          <Plural value={folderCount} one="# folder" other="# folders" />
          <span aria-hidden> · </span>
          <CardMetaDate
            date={dataroom.updatedAt}
            formatOptions={{
              month: "short",
              day: "numeric",
              year: "numeric",
            }}
          />
        </span>
      </span>
    </>
  );
}
