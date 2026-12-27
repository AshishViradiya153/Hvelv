"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Checkbox } from "@hvelv/ui/components/checkbox";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { cn } from "@hvelv/ui/lib/utils";

import {
  TASK_BOX_FILTER_COLORS,
  TASK_BOX_FILTER_OPTIONS,
  TASK_BOX_FILTER_RING_COLORS,
  type TaskBoxFilter,
  type TaskBoxFilterCounts,
} from "@/features/datarooms/lib";

interface TasksStatusFiltersProps {
  boxCounts: TaskBoxFilterCounts | undefined;
  selectedFilter: TaskBoxFilter;
  onSelectFilter: (filter: TaskBoxFilter) => void;
  isLoading?: boolean | undefined;
}

export function TasksStatusFilters({
  boxCounts,
  selectedFilter,
  onSelectFilter,
  isLoading = false,
}: TasksStatusFiltersProps) {
  const { i18n, t } = useLingui();

  return (
    <div
      role="group"
      aria-label={t`Task status filters`}
      aria-busy={isLoading || undefined}
      className={cn(
        "flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain pb-1",
        "[scrollbar-width:thin]",
        "sm:grid sm:snap-none sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:pb-0",
        "lg:grid-cols-6",
      )}
    >
      {TASK_BOX_FILTER_OPTIONS.map((option) => {
        const isActive = selectedFilter === option.value;
        const count = boxCounts?.[option.value] ?? 0;
        const label = i18n._(option.label);

        return (
          <div
            key={option.value}
            role="button"
            tabIndex={isLoading ? -1 : 0}
            onClick={isLoading ? undefined : () => onSelectFilter(option.value)}
            onKeyDown={(event) => {
              if (!isLoading && (event.key === "Enter" || event.key === " ")) {
                event.preventDefault();
                onSelectFilter(option.value);
              }
            }}
            aria-disabled={isLoading || undefined}
            aria-pressed={isActive}
            aria-label={t`${label}: ${count} tasks`}
            className={cn(
              "group bg-card relative flex shrink-0 cursor-pointer snap-start flex-col justify-between rounded-md border text-left transition-all",
              "w-[8.75rem] p-3",
              "sm:min-h-[88px] sm:w-auto sm:shrink sm:p-4",
              "hover:border-foreground-muted hover:shadow-sm",
              "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
              isActive
                ? cn(
                    "border-transparent shadow-sm ring-2",
                    TASK_BOX_FILTER_RING_COLORS[option.value],
                  )
                : "border-border",
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <span
                className={cn(
                  "inline-flex max-w-full items-center rounded-md px-2 py-0.5 text-xs font-medium",
                  TASK_BOX_FILTER_COLORS[option.value],
                )}
              >
                {label}
              </span>
              <Checkbox
                checked={isActive}
                aria-hidden
                tabIndex={-1}
                disabled={isLoading}
                className="pointer-events-none ml-auto shrink-0"
              />
            </div>
            <div className="mt-2 sm:mt-3">
              {isLoading ? (
                <Skeleton className="h-7 w-10" aria-hidden />
              ) : (
                <span className="text-foreground text-xl font-semibold tabular-nums sm:text-2xl">
                  {count.toLocaleString()}
                </span>
              )}
              <p className="text-muted-foreground mt-0.5 text-xs">
                <Trans>tasks</Trans>
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
