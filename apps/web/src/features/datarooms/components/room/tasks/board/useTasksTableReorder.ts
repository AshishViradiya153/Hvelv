"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import type { ExtendedColumnSort } from "@hvelv/ui/types/dataTable";

import type { Task, TaskBoxFilter } from "@/features/datarooms/lib";
import {
  moveItemAtIndex,
  sameListItems,
} from "@/features/datarooms/shared/ordering/contentReorder.ts";
import { rebalanceBoardItem } from "@/lib/actions/board";

interface TasksTableReorderArgs {
  items: Task[];
  sorting: ExtendedColumnSort<Task>[];
  defaultSorting: ExtendedColumnSort<Task>[];
  orderIndexColumnId: string;
  taskFilter: TaskBoxFilter;
  hasActiveFilters: boolean;
  attention?: string | null | undefined;
  isPaginated?: boolean | undefined;
  readOnly?: boolean | undefined;
  dataRoomId: string;
  organizationId: string;
  onReordered: () => void;
}

export function useTasksTableReorder({
  items,
  sorting,
  defaultSorting,
  orderIndexColumnId,
  taskFilter,
  hasActiveFilters,
  attention = null,
  isPaginated = false,
  readOnly = false,
  dataRoomId,
  organizationId,
  onReordered,
}: TasksTableReorderArgs) {
  const { t } = useLingui();

  const isDefaultSort = useMemo(
    () =>
      sorting.length === defaultSorting.length &&
      sorting.every(
        (entry, index) =>
          entry.id === defaultSorting[index]?.id &&
          entry.desc === defaultSorting[index].desc,
      ),
    [defaultSorting, sorting],
  );

  const canReorder = useMemo(
    () =>
      !readOnly &&
      taskFilter !== "archived" &&
      items.length > 1 &&
      isDefaultSort &&
      !hasActiveFilters &&
      !attention &&
      !isPaginated,
    [
      attention,
      hasActiveFilters,
      isDefaultSort,
      isPaginated,
      items.length,
      readOnly,
      taskFilter,
    ],
  );

  const [displayItems, setDisplayItems] = useState(items);
  const [isSaving, setIsSaving] = useState(false);
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Content guard, not identity: callers may recreate the array per render.
  const [prevItems, setPrevItems] = useState(items);
  if (!sameListItems(prevItems, items)) {
    setPrevItems(items);
    if (!isSaving) setDisplayItems(items);
  }

  const orderIndexAsc = useMemo(
    () =>
      sorting.find((entry) => entry.id === orderIndexColumnId)?.desc === false,
    [orderIndexColumnId, sorting],
  );

  const handleSortableMove = useCallback(
    ({
      activeIndex,
      overIndex,
    }: {
      activeIndex: number;
      overIndex: number;
    }) => {
      if (!canReorder || isSaving) return;
      if (activeIndex === overIndex) return;

      const prev = displayItems;
      const active = prev[activeIndex];
      const over = prev[overIndex];
      if (!active || !over) return;

      const displayBefore = activeIndex > overIndex;
      const placeBefore = orderIndexAsc ? displayBefore : !displayBefore;

      setDisplayItems(moveItemAtIndex(prev, activeIndex, overIndex));
      setIsSaving(true);

      void (async () => {
        try {
          const result = await rebalanceBoardItem({
            itemId: active.id,
            overItemId: over.id,
            placeBefore,
            dataRoomId,
            organizationId,
          });
          if (!result.success) {
            setDisplayItems(itemsRef.current);
            toast.error(result.error || t`Failed to save order`);
            onReordered();
            return;
          }
          onReordered();
        } catch (_error) {
          setDisplayItems(itemsRef.current);
          toast.error(t`Failed to save order`);
          onReordered();
        } finally {
          setIsSaving(false);
        }
      })();
    },
    [
      canReorder,
      dataRoomId,
      displayItems,
      isSaving,
      onReordered,
      orderIndexAsc,
      organizationId,
      t,
    ],
  );

  return {
    canReorder,
    displayItems: canReorder ? displayItems : items,
    handleSortableMove,
    isSaving,
  };
}
