"use client";

import { Users } from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import type { DropdownOption } from "@/components/common/forms/DropdownSelect";
import { PinnedBadge } from "@/features/datarooms/components/PinnedBadge";
import { AttachedTagChips, type TagOption } from "@/features/tags";

import { GroupRowActions } from "../GroupRowActions";
import type { GroupRow } from "../useGroupsList";
import { GroupMetaLine, groupTagsOf } from "./GroupItemParts";

interface GroupsListViewProps {
  groups: GroupRow[];
  tagById: Map<string, TagOption>;
  isPinned: (id: string) => boolean;
  onOpen: (groupId: string) => void;
  getRowActionOptions: (group: GroupRow) => DropdownOption[];
  onRowAction: (group: GroupRow, action: string | null) => void;
  activeTagIds: Set<string>;
  onTagToggle: (tagId: string) => void;
  isLoading?: boolean | undefined;
}

export function GroupsListView({
  groups,
  tagById,
  isPinned,
  onOpen,
  getRowActionOptions,
  onRowAction,
  activeTagIds,
  onTagToggle,
  isLoading = false,
}: GroupsListViewProps) {
  return (
    <ul
      className="divide-border border-border divide-y overflow-hidden rounded-lg border"
      aria-busy={isLoading || undefined}
    >
      {isLoading
        ? Array.from({ length: 3 }).map((_, index) => (
            <li
              key={`group-row-skeleton-${index}`}
              className="flex items-center gap-3 px-4 py-3"
            >
              <Skeleton className="size-9 shrink-0 rounded-md" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3 w-20" />
              </div>
              <Skeleton className="h-3 w-16" />
            </li>
          ))
        : groups.map((group) => {
            const pinned = isPinned(group.id);
            const groupTags = groupTagsOf(group, tagById);
            return (
              <li key={group.id}>
                <div className="focus-within:bg-muted/30 hover:bg-muted/30 flex w-full flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-left transition-colors">
                  <button
                    type="button"
                    onClick={() => onOpen(group.id)}
                    className="group/open focus-visible:ring-primary/40 flex min-w-0 flex-1 basis-0 cursor-pointer items-center gap-3 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-inset"
                  >
                    <span
                      className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-md transition-colors"
                      aria-hidden
                    >
                      <Users className="h-4.5 w-4.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="text-foreground block min-w-0 text-sm font-medium underline-offset-3 group-hover/open:underline group-hover/open:decoration-dotted">
                          <ScrollText>{group.name}</ScrollText>
                        </span>
                        {pinned && <PinnedBadge />}
                      </span>
                      <GroupMetaLine
                        group={group}
                        className="text-muted-foreground block truncate text-xs"
                      />
                    </span>
                  </button>
                  <AttachedTagChips
                    tags={groupTags}
                    activeTagIds={activeTagIds}
                    onToggle={onTagToggle}
                    className="hidden lg:flex"
                  />
                  <GroupRowActions
                    options={getRowActionOptions(group)}
                    onAction={(action) => onRowAction(group, action)}
                  />
                  <AttachedTagChips
                    tags={groupTags}
                    activeTagIds={activeTagIds}
                    onToggle={onTagToggle}
                    className="w-full basis-full lg:hidden"
                  />
                </div>
              </li>
            );
          })}
    </ul>
  );
}
