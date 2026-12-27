"use client";

import { useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import { CommandInput } from "@hvelv/ui/components/commandInput";
import { DropdownButton } from "@hvelv/ui/components/dropdownButton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@hvelv/ui/components/dropdownMenu";
import { Check, ChevronsUpDown } from "@hvelv/ui/components/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

export type DropdownItemOption = {
  value: string;
  label: string;
  triggerLabel?: string | undefined;
  description?: string | undefined;
  icon?: ReactNode | undefined;
  keywords?: string[] | undefined;
  disabled?: boolean | undefined;
  destructive?: boolean | undefined;
  itemVariant?: "default" | "destructive" | undefined;
  className?: string | undefined;
  tooltip?: string | undefined;
};

export type DropdownSeparatorOption = {
  type: "separator";
  id: string;
};

export type DropdownSubmenuOption = {
  type: "submenu";
  id: string;
  label: string;
  icon?: ReactNode | undefined;
  disabled?: boolean | undefined;
  items: DropdownItemOption[];
};

export type DropdownOption =
  DropdownItemOption | DropdownSeparatorOption | DropdownSubmenuOption;

const DROPDOWN_MAX_HEIGHT = "max-h-72";

export function isSeparator(
  dropdownOption: DropdownOption,
): dropdownOption is DropdownSeparatorOption {
  return "type" in dropdownOption && dropdownOption.type === "separator";
}

export function isSubmenu(
  dropdownOption: DropdownOption,
): dropdownOption is DropdownSubmenuOption {
  return "type" in dropdownOption && dropdownOption.type === "submenu";
}

function isItem(
  dropdownOption: DropdownOption,
): dropdownOption is DropdownItemOption {
  return !isSeparator(dropdownOption) && !isSubmenu(dropdownOption);
}

function findItemOption(
  options: DropdownOption[],
  value: string | null,
): DropdownItemOption | undefined {
  if (value == null) return undefined;

  return options.find(
    (o): o is DropdownItemOption => isItem(o) && o.value === value,
  );
}

function getTriggerDisplayLabel(
  option: DropdownItemOption | undefined,
): string | undefined {
  if (!option) return undefined;
  return option.triggerLabel ?? option.label;
}

export function DropdownSelect({
  value,
  placeholder,
  options,
  pinnedOptions,
  disabled,
  onValueChange,
  searchPlaceholder,
  noResultsText,
  showSearch = true,
  showChevron = true,
  matchTriggerWidth: matchTriggerWidthProp,
  contentAlign,
  menuLabel,
  onTriggerClick,
  onMenuCloseAutoFocus,
  preventMenuCloseAutoFocus = false,
  triggerClassName,
  contentClassName,
  renderTrigger,
  renderOptionRight,
  onSearchChange,
}: {
  value: string | null;
  placeholder: string;
  options: DropdownOption[];
  pinnedOptions?: DropdownItemOption[] | undefined;
  disabled?: boolean | undefined;
  onValueChange: (value: string | null) => void;
  searchPlaceholder?: string | undefined;
  noResultsText?: string | undefined;
  showSearch?: boolean | undefined;
  showChevron?: boolean | undefined;
  matchTriggerWidth?: boolean | undefined;
  contentAlign?: "start" | "center" | "end" | undefined;
  menuLabel?: string | undefined;
  onTriggerClick?: ((e: MouseEvent<HTMLButtonElement>) => void) | undefined;
  /** Override Radix close focus (e.g. preventDefault when opening an inline editor). */
  onMenuCloseAutoFocus?: ((event: Event) => void) | undefined;
  preventMenuCloseAutoFocus?: boolean | undefined;
  triggerClassName?: string | undefined;
  contentClassName?: string | undefined;
  renderTrigger?:
    | ((args: {
        selected: DropdownItemOption | undefined;
        placeholder: string;
      }) => ReactNode)
    | undefined;
  renderOptionRight?: ((opt: DropdownItemOption) => ReactNode) | undefined;
  /** Server-searched: report the query; `options` is already filtered. */
  onSearchChange?: ((query: string) => void) | undefined;
}) {
  const { t } = useLingui();
  const resolvedSearchPlaceholder = searchPlaceholder ?? t`Search…`;
  const resolvedNoResultsText = noResultsText ?? t`No results`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const matchTriggerWidth = matchTriggerWidthProp ?? showSearch;

  const selected =
    findItemOption(pinnedOptions ?? [], value) ??
    findItemOption(options, value);

  const triggerDisplayLabel = getTriggerDisplayLabel(selected);

  const filtered = useMemo(() => {
    if (!showSearch || onSearchChange) return options;
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return options;

    return options.filter((option) => {
      if (isSeparator(option)) return false;
      if (isSubmenu(option)) {
        if (option.label.toLowerCase().includes(normalizedQuery)) return true;
        return option.items.some(
          (item) =>
            item.label.toLowerCase().includes(normalizedQuery) ||
            item.value.toLowerCase().includes(normalizedQuery),
        );
      }
      if (option.label.toLowerCase().includes(normalizedQuery)) return true;
      if (option.value.toLowerCase().includes(normalizedQuery)) return true;
      if (
        option.keywords?.some((keyword) =>
          keyword.toLowerCase().includes(normalizedQuery),
        )
      ) {
        return true;
      }
      return false;
    });
  }, [options, query, showSearch, onSearchChange]);

  const isInteractionDisabled = Boolean(disabled);

  const pinnedItemCount = pinnedOptions?.length ?? 0;
  const filteredItemCount = useMemo(
    () => filtered.filter((o) => isItem(o) || isSubmenu(o)).length,
    [filtered],
  );

  const renderItem = (opt: DropdownItemOption) => {
    const optionLabel = opt.label;
    const variant =
      opt.itemVariant ?? (opt.destructive ? "destructive" : "default");

    const item = (
      <DropdownMenuItem
        key={opt.value}
        {...(opt.disabled !== undefined ? { disabled: opt.disabled } : {})}
        variant={variant}
        className={cn(
          "flex w-full cursor-pointer items-center justify-between gap-2 px-2 py-1",
          "data-highlighted:bg-accent data-highlighted:text-accent-foreground",
          "data-highlighted:[&_svg]:text-accent-foreground!",
          "data-[variant=destructive]:data-highlighted:bg-destructive/10 data-[variant=destructive]:data-highlighted:text-destructive dark:data-[variant=destructive]:data-highlighted:bg-destructive/20",
          "data-[variant=destructive]:data-highlighted:[&_svg]:text-destructive!",
          opt.className,
        )}
        onSelect={() => {
          if (opt.disabled) return;
          onValueChange(opt.value);
          setOpen(false);
        }}
        aria-label={t`Select: ${optionLabel}`}
      >
        <div className="flex items-center gap-2">
          {opt.icon && (
            <span className="text-muted-foreground inline-flex shrink-0 items-center justify-center **:data-locale-flag:h-4 [&_svg]:h-4 [&_svg]:w-4">
              {opt.icon}
            </span>
          )}
          {opt.description ? (
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm">{opt.label}</span>
              <span className="text-muted-foreground truncate text-xs">
                {opt.description}
              </span>
            </div>
          ) : (
            <span className="text-sm">{opt.label}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {renderOptionRight ? renderOptionRight(opt) : null}
          {value === opt.value && <Check className="h-4 w-4" />}
        </div>
      </DropdownMenuItem>
    );

    if (opt.tooltip) {
      return (
        <Tooltip key={opt.value}>
          <TooltipTrigger asChild>
            <span className="flex w-full min-w-0">{item}</span>
          </TooltipTrigger>
          <TooltipContent side="left" className="max-w-xs">
            <p className="text-xs">{opt.tooltip}</p>
          </TooltipContent>
        </Tooltip>
      );
    }

    return item;
  };

  const renderSubmenu = (opt: DropdownSubmenuOption) => (
    <DropdownMenuSub key={opt.id}>
      <DropdownMenuSubTrigger
        {...(opt.disabled !== undefined ? { disabled: opt.disabled } : {})}
        className="flex w-full cursor-pointer items-center gap-2 px-2 py-1 text-sm"
      >
        {opt.icon ? (
          <span className="text-muted-foreground inline-flex shrink-0 items-center justify-center [&_svg]:h-4 [&_svg]:w-4">
            {opt.icon}
          </span>
        ) : null}
        <span className="truncate">{opt.label}</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="min-w-40 p-1">
        {opt.items.map((item) => renderItem(item))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );

  return (
    <DropdownMenu
      open={isInteractionDisabled ? false : open}
      onOpenChange={(next) => {
        if (isInteractionDisabled && next) return;
        setOpen(next);
        if (!next) {
          setQuery("");
          onSearchChange?.("");
        }
      }}
    >
      <DropdownMenuTrigger asChild>
        <DropdownButton
          disabled={isInteractionDisabled}
          aria-label={triggerDisplayLabel ?? placeholder}
          aria-haspopup={showSearch ? "dialog" : "menu"}
          aria-disabled={isInteractionDisabled}
          onClick={(e) => {
            if (isInteractionDisabled) {
              e.preventDefault();
              e.stopPropagation();
              return;
            }
            onTriggerClick?.(e);
          }}
          className={cn(
            showChevron ? "w-full justify-between" : "justify-center",
            "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
            triggerClassName,
          )}
        >
          {renderTrigger ? (
            renderTrigger({ selected, placeholder })
          ) : (
            <div className="flex min-w-0 items-center gap-2 pl-1.5 **:data-locale-flag:h-4 [&_svg]:h-4 [&_svg]:w-4">
              {selected?.icon}
              <span className="min-w-0 truncate text-sm">
                {triggerDisplayLabel ?? placeholder}
              </span>
            </div>
          )}
          {showChevron ? (
            <ChevronsUpDown className="text-muted-foreground h-3 w-3 shrink-0" />
          ) : null}
        </DropdownButton>
      </DropdownMenuTrigger>
      {!isInteractionDisabled ? (
        <DropdownMenuContent
          {...(contentAlign !== undefined ? { align: contentAlign } : {})}
          {...(() => {
            const handler =
              onMenuCloseAutoFocus ??
              (preventMenuCloseAutoFocus
                ? (event: Event) => {
                    event.preventDefault();
                  }
                : undefined);
            return handler !== undefined ? { onCloseAutoFocus: handler } : {};
          })()}
          className={cn(
            matchTriggerWidth && "w-(--radix-dropdown-menu-trigger-width)",
            showSearch && DROPDOWN_MAX_HEIGHT,
            showSearch && "flex flex-col overflow-hidden p-0",
            contentClassName,
          )}
        >
          {showSearch ? (
            <div className="bg-popover shrink-0 border-b p-1">
              <CommandInput
                placeholder={resolvedSearchPlaceholder}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  onSearchChange?.(e.target.value);
                }}
                aria-label={t`Search options`}
                onKeyDown={(e) => e.stopPropagation()}
              />
            </div>
          ) : null}
          <div
            className={cn(
              showSearch && "min-h-0 flex-1 overflow-y-auto p-1",
              !showSearch && "contents",
            )}
          >
            {!showSearch && menuLabel ? (
              <>
                <DropdownMenuLabel className="text-foreground/90 text-xs font-medium">
                  {menuLabel}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
              </>
            ) : null}
            <DropdownMenuGroup>
              {pinnedOptions?.map((opt) => renderItem(opt))}
              {pinnedItemCount > 0 && filteredItemCount > 0 ? (
                <DropdownMenuSeparator />
              ) : null}
              {filteredItemCount === 0 && pinnedItemCount === 0 ? (
                <div className="text-muted-foreground px-2 py-1.5 text-center text-xs">
                  {resolvedNoResultsText}
                </div>
              ) : (
                filtered.map((opt) =>
                  isSeparator(opt) ? (
                    <DropdownMenuSeparator key={opt.id} />
                  ) : isSubmenu(opt) ? (
                    renderSubmenu(opt)
                  ) : (
                    renderItem(opt)
                  ),
                )
              )}
            </DropdownMenuGroup>
          </div>
        </DropdownMenuContent>
      ) : null}
    </DropdownMenu>
  );
}
