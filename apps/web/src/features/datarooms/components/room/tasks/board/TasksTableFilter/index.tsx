"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { ListFilter } from "@hvelv/ui/components/icons";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@hvelv/ui/components/popover";

import { FilterCheckboxList } from "@/components/common/filterPopoverCheckboxList";
import {
  FilterPopoverMenuColumn,
  FilterPopoverMenuItem,
} from "@/components/common/filterPopoverMenu";
import { RangeFilterWithPresets } from "@/components/common/rangeFilterWithPresets";
import type { TaskActionFilter } from "@/features/datarooms/lib";
import type { BoardItemStatus } from "@/features/datarooms/schemas/board";

import {
  useTasksTableFilter,
  type TasksTableFilterProps,
} from "./useTasksTableFilter";

export function TasksTableFilter(props: TasksTableFilterProps) {
  const { t } = useLingui();

  const filter = useTasksTableFilter(props);

  return (
    <Popover open={filter.open} onOpenChange={filter.handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className={
            filter.isAnyFilterActive ? "border-primary" : "border-dashed"
          }
          aria-label={t`Filter tasks`}
          tooltip={
            filter.isAnyFilterActive ? t`Edit task filters` : t`Filter tasks`
          }
          icon={<ListFilter className="h-4 w-4" />}
        />
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="end">
        <div className="flex">
          {filter.panel === "menu" ? (
            <FilterPopoverMenuColumn>
              {filter.filterMenuEntries.map((entry) => (
                <FilterPopoverMenuItem
                  key={entry.panel}
                  onClick={() => filter.openFilterPanel(entry.panel)}
                >
                  {entry.label}
                </FilterPopoverMenuItem>
              ))}
              {filter.isAnyFilterActive ? (
                <FilterPopoverMenuItem muted onClick={filter.clearAllFilters}>
                  {t`Clear all`}
                </FilterPopoverMenuItem>
              ) : null}
            </FilterPopoverMenuColumn>
          ) : filter.panel !== "start" && filter.panel !== "due" ? (
            <FilterPopoverMenuColumn>
              <FilterPopoverMenuItem muted onClick={filter.handlePanelBack}>
                {t`Back`}
              </FilterPopoverMenuItem>
            </FilterPopoverMenuColumn>
          ) : null}

          {filter.panel === "status" ? (
            <FilterCheckboxList<BoardItemStatus>
              options={filter.statusOptions}
              selected={filter.statusSelected}
              onToggle={filter.toggleStatus}
              onClear={() => filter.onStatusesRawChange(null)}
              clearLabel={t`Clear`}
              clearDisabled={!filter.isStatusActive}
            />
          ) : null}

          {filter.panel === "assignees" ? (
            <FilterCheckboxList<string>
              options={filter.assigneeOptions}
              selected={filter.assigneeSelected}
              onToggle={filter.toggleAssignee}
              onSearchChange={filter.setMemberSearch}
              searchPlaceholder={t`Search members…`}
              emptyLabel={t`No results`}
              onClear={() => filter.onAssigneesRawChange(null)}
              clearLabel={t`Clear`}
              clearDisabled={!filter.isAssigneeActive}
            />
          ) : null}

          {filter.panel === "action" ? (
            <FilterCheckboxList<TaskActionFilter>
              options={filter.actionOptions}
              selected={filter.actionSelected}
              onToggle={filter.toggleActionType}
              onClear={() => filter.onActionTypesRawChange(null)}
              clearLabel={t`Clear`}
              clearDisabled={!filter.isActionActive}
            />
          ) : null}

          {filter.panel === "createdBy" ? (
            <FilterCheckboxList<string>
              options={filter.assigneeOptions}
              selected={filter.createdBySelected}
              onToggle={filter.toggleCreatedBy}
              onSearchChange={filter.setMemberSearch}
              searchPlaceholder={t`Search members…`}
              emptyLabel={t`No results`}
              onClear={() => filter.onCreatedByRawChange(null)}
              clearLabel={t`Clear`}
              clearDisabled={!filter.isCreatedByActive}
            />
          ) : null}

          {filter.panel === "start" || filter.panel === "due" ? (
            <RangeFilterWithPresets
              timeZone={filter.timeZone}
              draftRange={filter.draftRange}
              onDraftRangeChange={filter.setDraftRange}
              onApply={filter.handleApplyDate}
              onClear={filter.handleClearDatePanel}
              onBack={filter.resetPanelState}
              applyLabel={t`Apply`}
              clearLabel={t`Clear`}
              applyDisabled={!filter.canApply}
              clearDisabled={
                !filter.activeDateFilter?.isActive && !filter.hasDraftSelection
              }
            />
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
