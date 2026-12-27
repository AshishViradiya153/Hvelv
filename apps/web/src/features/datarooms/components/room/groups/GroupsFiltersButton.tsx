"use client";

import { useLingui } from "@lingui/react/macro";

import type { DateFilterController } from "@/features/content";
import { DataroomsFiltersButton } from "@/features/datarooms/components/rooms/DataroomsFiltersButton";
import type { TagOption } from "@/features/tags";

export function GroupsFiltersButton({
  created,
  tags,
  selectedTagIds,
  onTagToggle,
  onClearAll,
}: {
  created: DateFilterController;
  tags: TagOption[];
  selectedTagIds: string[];
  onTagToggle: (tagId: string) => void;
  onClearAll: () => void;
}) {
  const { t } = useLingui();

  return (
    <DataroomsFiltersButton
      created={created}
      tags={tags}
      selectedTagIds={selectedTagIds}
      onTagToggle={onTagToggle}
      onClearAll={onClearAll}
      filterLabel={t`Filter groups`}
    />
  );
}
