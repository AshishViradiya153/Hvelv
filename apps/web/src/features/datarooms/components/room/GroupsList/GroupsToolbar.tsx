"use client";

import { useLingui } from "@lingui/react/macro";

import { LayoutGrid, List } from "@hvelv/ui/components/icons";
import { SearchPersisted } from "@hvelv/ui/components/searchPersisted";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@hvelv/ui/components/segmentedControl";

import type { DateFilterController } from "@/features/content";
import { GroupsFiltersButton } from "@/features/datarooms/components/room/groups/GroupsFiltersButton";
import type { TagOption } from "@/features/tags";

interface GroupsToolbarProps {
  onSearchChange: (value: string) => void;
  created: DateFilterController;
  tags: TagOption[];
  selectedTagIds: string[];
  onTagToggle: (tagId: string) => void;
  onClearAll: () => void;
  viewMode: "list" | "grid";
  onViewModeChange: (mode: "list" | "grid") => void;
}

export function GroupsToolbar({
  onSearchChange,
  created,
  tags,
  selectedTagIds,
  onTagToggle,
  onClearAll,
  viewMode,
  onViewModeChange,
}: GroupsToolbarProps) {
  const { t } = useLingui();

  return (
    <div className="mb-4 flex flex-row justify-between gap-3">
      <div className="min-w-0 sm:max-w-md">
        <SearchPersisted
          urlParam="search"
          placeholder={t`Search groups...`}
          onChangeDebounced={onSearchChange}
          debounceTimeoutMs={300}
        />
      </div>
      <div className="flex items-center gap-2">
        <GroupsFiltersButton
          created={created}
          tags={tags}
          selectedTagIds={selectedTagIds}
          onTagToggle={onTagToggle}
          onClearAll={onClearAll}
        />
        <SegmentedControl
          type="single"
          value={viewMode}
          onValueChange={(value) => {
            if (value) {
              onViewModeChange(value as "list" | "grid");
            }
          }}
          aria-label={t`View mode`}
        >
          <SegmentedControlItem
            value="list"
            icon={<List className="h-4 w-4" />}
            aria-label={t`List view`}
            tooltip={t`List view`}
            className="px-2"
          />
          <SegmentedControlItem
            value="grid"
            icon={<LayoutGrid className="h-4 w-4" />}
            aria-label={t`Grid view`}
            tooltip={t`Grid view`}
            className="px-2"
          />
        </SegmentedControl>
      </div>
    </div>
  );
}
