"use client";

import { Users } from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import type { DropdownOption } from "@/components/common/forms/DropdownSelect";
import { PinnedBadge } from "@/features/datarooms/components/PinnedBadge";
import { AttachedTagChips, type TagOption } from "@/features/tags";

import { GroupRowActions } from "../GroupRowActions";
import type { GroupRow } from "../useGroupsList";
import { GroupMetaLine, groupTagsOf } from "./GroupItemParts";

interface GroupsGridViewProps {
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

export function GroupsGridView({
  groups,
  tagById,
  isPinned,
  onOpen,
  getRowActionOptions,
  onRowAction,
  activeTagIds,
  onTagToggle,
  isLoading = false,
}: GroupsGridViewProps) {
  return (
    <div
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
      aria-busy={isLoading || undefined}
    >
      {isLoading
        ? Array.from({ length: 3 }).map((_, index) => (
            <div
              key={`group-card-skeleton-${index}`}
              className="border-border flex flex-col rounded-lg border p-4"
            >
              <div className="flex items-center gap-3">
                <Skeleton className="size-10 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
              <Skeleton className="mt-3 h-5 w-24" />
            </div>
          ))
        : groups.map((group) => {
            const pinned = isPinned(group.id);
            const groupTags = groupTagsOf(group, tagById);
            return (
              <div
                key={group.id}
                className="border-border hover:bg-muted/30 group flex flex-col rounded-lg border p-4 transition-colors"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onOpen(group.id)}
                    className="group/open focus-visible:ring-primary/40 flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-inset"
                  >
                    <span
                      className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-md transition-colors"
                      aria-hidden
                    >
                      <Users className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="text-foreground line-clamp-2 text-sm font-medium underline-offset-3 group-hover/open:underline group-hover/open:decoration-dotted">
                          {group.name}
                        </span>
                        {pinned && <PinnedBadge />}
                      </span>
                      <GroupMetaLine group={group} />
                    </span>
                  </button>
                  <GroupRowActions
                    options={getRowActionOptions(group)}
                    onAction={(action) => onRowAction(group, action)}
                  />
                </div>
                <AttachedTagChips
                  tags={groupTags}
                  activeTagIds={activeTagIds}
                  onToggle={onTagToggle}
                  className="mt-3"
                />
              </div>
            );
          })}
    </div>
  );
}
