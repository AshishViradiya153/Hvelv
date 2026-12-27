"use client";

import { GripVertical } from "@hvelv/ui/components/icons";
import { SortableOverlay } from "@hvelv/ui/components/sortable";

import { type Task } from "@/features/datarooms/lib";

export function TasksTableSortableOverlay({ tasks }: { tasks: Task[] }) {
  return (
    <SortableOverlay>
      {({ value }) => {
        const dragged = tasks.find((item) => item.id === value);
        if (!dragged) return null;
        return (
          <div className="bg-card border-border flex w-full items-center gap-2 rounded-md border px-3 py-2 shadow-lg">
            <GripVertical
              className="text-muted-foreground size-4 shrink-0"
              aria-hidden
            />
            <span className="line-clamp-1 min-w-0 flex-1 text-sm font-medium">
              {dragged.title}
            </span>
          </div>
        );
      }}
    </SortableOverlay>
  );
}
