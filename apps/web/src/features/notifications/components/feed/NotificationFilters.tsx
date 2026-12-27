"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Checkbox } from "@hvelv/ui/components/checkbox";
import { ListFilter } from "@hvelv/ui/components/icons";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@hvelv/ui/components/popover";
import { Tabs, TabsList, TabsTrigger } from "@hvelv/ui/components/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";

import { CATEGORY_ORDER, categoryLabel } from "../../categories";
import type { FeedFilter } from "../../hooks/useFeed";
import type { NotificationItemCategory } from "../../hooks/useNotifications";

/** All/Unread switch. Left side of every notification toolbar. */
function ReadStateTabs({
  filter,
  onFilterChange,
}: {
  filter: FeedFilter;
  onFilterChange: (next: FeedFilter) => void;
}) {
  return (
    <Tabs
      value={filter}
      onValueChange={(value) => onFilterChange(value as FeedFilter)}
      className="shrink-0"
    >
      <TabsList>
        <TabsTrigger value="all">
          <Trans>All</Trans>
        </TabsTrigger>
        <TabsTrigger value="unread">
          <Trans>Unread</Trans>
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

/** Multi-select categories; stays open between picks. */
function CategoryFilterButton({
  selected,
  onToggle,
  onClear,
}: {
  /** Empty means all categories. */
  selected: NotificationItemCategory[];
  onToggle: (category: NotificationItemCategory) => void;
  onClear: () => void;
}) {
  const { t } = useLingui();
  const active = selected.length > 0;
  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <span className="relative inline-flex">
              <Button
                variant={active ? "secondary" : "ghost"}
                size="icon"
                className="size-7"
                icon={<ListFilter />}
                aria-label={t`Filter by category`}
              />
              {active ? (
                <span
                  aria-hidden
                  className="bg-primary text-primary-foreground pointer-events-none absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full text-xs leading-none font-medium"
                >
                  {selected.length}
                </span>
              ) : null}
            </span>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" align="center">
          <Trans>Filter</Trans>
        </TooltipContent>
      </Tooltip>
      <PopoverContent
        align="end"
        className="w-60 p-1.5"
        // Marked subtree is exempt from the popover's outside-click dismissal.
        data-notification-filter=""
      >
        <div className="flex items-center justify-between gap-2 px-2 py-1">
          <p className="text-xs font-medium">
            <Trans>Filter</Trans>
          </p>
          {active ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-1.5 text-xs"
              onClick={onClear}
              text={<Trans>Clear</Trans>}
            />
          ) : null}
        </div>
        {CATEGORY_ORDER.map((category) => (
          <label
            key={category}
            className="hover:bg-accent flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm"
          >
            <Checkbox
              checked={selected.includes(category)}
              onCheckedChange={() => onToggle(category)}
            />
            <span className="min-w-0 flex-1 truncate">
              {categoryLabel(category)}
            </span>
          </label>
        ))}
      </PopoverContent>
    </Popover>
  );
}

interface NotificationFiltersProps {
  filter: FeedFilter;
  onFilterChange: (next: FeedFilter) => void;
  /** Empty means all categories. */
  categories: NotificationItemCategory[];
  onCategoryToggle: (category: NotificationItemCategory) => void;
  onCategoriesClear: () => void;
}

export function NotificationFilters({
  filter,
  onFilterChange,
  categories,
  onCategoryToggle,
  onCategoriesClear,
}: NotificationFiltersProps) {
  return (
    <div className="flex items-center justify-between gap-2">
      <ReadStateTabs filter={filter} onFilterChange={onFilterChange} />
      <CategoryFilterButton
        selected={categories}
        onToggle={onCategoryToggle}
        onClear={onCategoriesClear}
      />
    </div>
  );
}
