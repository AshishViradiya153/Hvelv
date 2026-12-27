"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { useCloseWhenDisabled } from "@hvelv/ui/components/dataTable/useCloseWhenDisabled";
import { ContentFilterIcon } from "@hvelv/ui/components/icons/ContentFilterIcon";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@hvelv/ui/components/popover";

import {
  FilterPopoverMenuColumn,
  FilterPopoverMenuItem,
} from "@/components/common/filterPopoverMenu";
import { RangeFilterCalendar } from "@/components/common/rangeFilterCalendar";
import { type DateFilterController } from "@/features/content/hooks/filters/shared/useDateFilter";
import { usePickerRange } from "@/features/content/hooks/filters/shared/usePickerRange";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { pickerFromUtc } from "@/lib/localization/pickerUtc";

const MENU = "menu";

type PanelContext = {
  openPanel: (key: string) => void;
  close: () => void;
};

export type FilterPopoverButtonProps = {
  /** Accessible name and inactive tooltip, already localized. */
  label: string;
  isFilterActive: boolean;
  /** Owns the date panel when set. */
  dateFilter?: DateFilterController | undefined;
  datePanelKey?: string | undefined;
  /** "side" renders the menu column beside the panel; "swap" replaces it. */
  layout?: "side" | "swap" | undefined;
  /** Open this panel on open instead of the menu (e.g. an active filter's panel). */
  initialPanel?: (() => string) | undefined;
  /** Clear-all handler; rendered only when the popover has something to clear. */
  onClearAll?: (() => void) | undefined;
  disabled?: boolean | undefined;
  renderItems: (ctx: PanelContext) => ReactNode;
  /** Non-date panels (ignored in "swap" layout). */
  renderPanel?:
    ((ctx: PanelContext & { panel: string }) => ReactNode) | undefined;
};

/** Shared filter-popover shell (trigger, lifecycle, date-draft, menu, clear); feature files keep facet items/panels. */
export function FilterPopoverButton({
  label,
  isFilterActive,
  dateFilter,
  datePanelKey = "date",
  layout = "side",
  initialPanel,
  onClearAll,
  disabled = false,
  renderItems,
  renderPanel,
}: FilterPopoverButtonProps) {
  const { t } = useLingui();
  const timeZone = useResolvedTimezone();
  const [open, setOpen] = useState(false);
  useCloseWhenDisabled(disabled, setOpen);
  const [panel, setPanel] = useState<string>(MENU);
  const {
    draftRange,
    setDraftRange,
    resetDraft,
    initDraft,
    commitDraft,
    canApply,
    hasDraftSelection,
  } = usePickerRange();

  const appliedPickerRange = useMemo(
    () => pickerFromUtc(dateFilter?.fromIso, dateFilter?.toIso, timeZone),
    [dateFilter?.fromIso, dateFilter?.toIso, timeZone],
  );

  const resetPanelState = useCallback(() => {
    setPanel(MENU);
    resetDraft();
  }, [resetDraft]);

  const close = useCallback(() => {
    setOpen(false);
    resetPanelState();
  }, [resetPanelState]);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (disabled && nextOpen) return;
      setOpen(nextOpen);
      if (nextOpen) {
        const initial = initialPanel?.() ?? MENU;
        if (initial === datePanelKey) initDraft(appliedPickerRange);
        setPanel(initial);
      } else {
        resetPanelState();
      }
    },
    [
      appliedPickerRange,
      datePanelKey,
      disabled,
      initDraft,
      initialPanel,
      resetPanelState,
    ],
  );

  const openPanel = useCallback(
    (next: string) => {
      if (next === datePanelKey) initDraft(appliedPickerRange);
      setPanel(next);
    },
    [appliedPickerRange, datePanelKey, initDraft],
  );

  const handleApplyDate = useCallback(() => {
    const committed = commitDraft(timeZone);
    if (!committed || !dateFilter) return;
    dateFilter.applyDateFilter(committed.fromIso, committed.toIso);
    close();
  }, [close, commitDraft, dateFilter, timeZone]);

  const handleClearDate = useCallback(() => {
    dateFilter?.clearDateFilter();
    close();
  }, [close, dateFilter]);

  const handleClearAll = useCallback(() => {
    onClearAll?.();
    close();
  }, [close, onClearAll]);

  // Clear-all wins; otherwise clearing falls back to the date range.
  const showClear = isFilterActive && Boolean(onClearAll ?? dateFilter);
  const handleClearClick = onClearAll ? handleClearAll : handleClearDate;

  const shellRef = useRef<HTMLDivElement>(null);
  // Swap mode unmounts the menu; moving focus to the new surface keeps the
  // keyboard out of <body> — Escape/outside-click still unwind the popover.
  useEffect(() => {
    if (layout !== "swap" || !open) return;
    shellRef.current?.focus();
  }, [layout, open, panel]);

  const calendar = (
    <RangeFilterCalendar
      selected={draftRange}
      onSelect={setDraftRange}
      onApply={handleApplyDate}
      onClear={handleClearDate}
      applyLabel={t`Apply`}
      clearLabel={t`Clear`}
      applyDisabled={!canApply}
      clearDisabled={!dateFilter?.isActive && !hasDraftSelection}
    />
  );
  const showDatePanel = panel === datePanelKey && dateFilter !== undefined;
  const menuColumn = (
    <FilterPopoverMenuColumn>
      {renderItems({ openPanel, close })}
      {showClear ? (
        <FilterPopoverMenuItem muted onClick={handleClearClick}>
          {t`Clear`}
        </FilterPopoverMenuItem>
      ) : null}
    </FilterPopoverMenuColumn>
  );

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          disabled={disabled}
          className={isFilterActive ? "border-primary" : "border-dashed"}
          aria-label={label}
          tooltip={isFilterActive ? t`Edit filters` : label}
          icon={<ContentFilterIcon className="h-4 w-4" />}
        />
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="end" aria-label={label}>
        <div ref={shellRef} tabIndex={-1} className="outline-none">
          {layout === "swap" ? (
            showDatePanel ? (
              calendar
            ) : (
              menuColumn
            )
          ) : (
            <div className="flex">
              {menuColumn}
              {showDatePanel ? calendar : null}
              {renderPanel && panel !== MENU && panel !== datePanelKey
                ? renderPanel({ openPanel, close, panel })
                : null}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
