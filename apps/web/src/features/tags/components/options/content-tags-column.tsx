"use client";

import { useMemo } from "react";

import { TableColumnHeader } from "@hvelv/ui/components/dataTable/columnHeader";
import type { ColumnDef } from "@hvelv/ui/types/dataTable";

import { resolveContentDisplayTags } from "@/features/tags/client";
import { TagsCell } from "@/features/tags/components/AttachedTagChips";

import type { TagOption } from "../../hooks/useTagOptions";

type RowWithTagIds = { tagIds: string[] };

type ContentTagsColumnOptions<T extends RowWithTagIds> = {
  label: string;
  tagOptions: TagOption[];
  selectedTagIds: readonly string[];
  onToggleTagFilter: (tagId: string) => void;
  enableTagFilter?: boolean | undefined;
  onAssignTags?: ((row: T) => void) | undefined;
};

export function createContentTagsColumn<T extends RowWithTagIds>({
  label,
  tagOptions,
  selectedTagIds,
  onToggleTagFilter,
  enableTagFilter = true,
  onAssignTags,
}: ContentTagsColumnOptions<T>): ColumnDef<T> {
  return {
    id: "tagIds",
    accessorFn: (row) => row.tagIds.join(","),
    size: 200,
    minSize: 150,
    maxSize: 300,
    header: ({ column }) => <TableColumnHeader column={column} label={label} />,
    cell: ({ row }) => {
      const tags = resolveContentDisplayTags(row.original.tagIds, tagOptions);
      return (
        <TagsCell
          tags={tags}
          readOnly={!enableTagFilter}
          isTagFiltered={(tag) =>
            enableTagFilter && selectedTagIds.includes(tag.id)
          }
          onToggleTag={(tag, e) => {
            e?.stopPropagation();
            onToggleTagFilter(tag.id);
          }}
          onAssignTags={
            onAssignTags ? () => onAssignTags(row.original) : undefined
          }
        />
      );
    },
    enableSorting: false,
    enableColumnFilter: false,
  };
}

export function useContentTagsColumn<T extends RowWithTagIds>(
  tagOptions: TagOption[],
  selectedTagIds: readonly string[],
  onToggleTagFilter: (tagId: string) => void,
  label: string,
  enableTagFilter = true,
  onAssignTags?: (row: T) => void,
) {
  return useMemo(
    () => ({
      label,
      tagOptions,
      selectedTagIds,
      onToggleTagFilter,
      enableTagFilter,
      onAssignTags,
    }),
    [
      label,
      tagOptions,
      selectedTagIds,
      onToggleTagFilter,
      enableTagFilter,
      onAssignTags,
    ],
  );
}
