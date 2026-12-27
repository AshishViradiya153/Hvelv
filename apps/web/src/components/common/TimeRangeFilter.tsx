"use client";

import { useCallback, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import { type DateRange } from "@hvelv/ui/components/calendar";
import { CalendarIcon, ChevronDown } from "@hvelv/ui/components/icons";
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
import { usePickerRange } from "@/features/content/hooks/filters/shared/usePickerRange";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { formatRangeLabel, utcToPicker } from "@/lib/localization/pickerUtc";
import {
  calculateDateRange,
  TIME_RANGE_PRESET_OPTIONS,
  type TimeRangeOption,
} from "@/lib/utils/dateRange";

interface TimeRangeFilterProps {
  timeZone?: string | undefined;
  value?: TimeRangeOption | undefined;
  dateRange?: DateRange | undefined;
  onChange: (preset: TimeRangeOption, dateRange?: DateRange) => void;
  clearPreset?: TimeRangeOption | undefined;
}

export function TimeRangeFilter({
  timeZone: timeZoneProp,
  value = "7d",
  dateRange,
  onChange,
  clearPreset = "7d",
}: TimeRangeFilterProps) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const resolvedTimeZone = useResolvedTimezone();
  const timeZone = timeZoneProp ?? resolvedTimeZone;

  const [open, setOpen] = useState(false);
  const [draftPreset, setDraftPreset] = useState<TimeRangeOption>(value);
  const {
    draftRange,
    setDraftRange,
    resetDraft,
    initDraft,
    canApply,
    hasDraftSelection,
  } = usePickerRange();

  const dateRangeFrom = dateRange?.from;
  const dateRangeTo = dateRange?.to;

  const appliedPickerRange = useMemo(() => {
    if (value !== "custom" || !dateRangeFrom || !dateRangeTo) {
      return undefined;
    }
    return utcToPicker(dateRangeFrom, dateRangeTo, timeZone);
  }, [dateRangeFrom, dateRangeTo, timeZone, value]);

  const defaultCustomDraftRange = useMemo(() => {
    const { start, end } = calculateDateRange("7d", undefined, timeZone);
    return utcToPicker(start, end, timeZone);
  }, [timeZone]);

  const resetDraftOnOpen = useCallback(() => {
    setDraftPreset(value);
    if (value === "custom") {
      initDraft(appliedPickerRange ?? defaultCustomDraftRange);
    } else {
      resetDraft();
    }
  }, [
    appliedPickerRange,
    defaultCustomDraftRange,
    initDraft,
    resetDraft,
    value,
  ]);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen);
      if (nextOpen) {
        resetDraftOnOpen();
      } else {
        resetDraft();
      }
    },
    [resetDraft, resetDraftOnOpen],
  );

  const handlePresetSelect = useCallback(
    (preset: TimeRangeOption) => {
      if (preset === "custom") {
        setDraftPreset("custom");
        setDraftRange(
          (current) => current ?? appliedPickerRange ?? defaultCustomDraftRange,
        );
        return;
      }

      setDraftPreset(preset);
      resetDraft();
      onChange(preset);
      setOpen(false);
    },
    [
      appliedPickerRange,
      defaultCustomDraftRange,
      onChange,
      resetDraft,
      setDraftRange,
    ],
  );

  const handleApply = useCallback(() => {
    if (!draftRange?.from) return;

    const endDay = draftRange.to ?? draftRange.from;
    onChange("custom", { from: draftRange.from, to: endDay });
    setOpen(false);
    resetDraft();
  }, [draftRange, onChange, resetDraft]);

  const handleClear = useCallback(() => {
    onChange(clearPreset);
    setDraftPreset(clearPreset);
    resetDraft();
    setOpen(false);
  }, [clearPreset, onChange, resetDraft]);

  const selectedPreset = TIME_RANGE_PRESET_OPTIONS.find(
    (preset) => preset.value === value,
  );

  let displayText = selectedPreset ? tr(selectedPreset.label) : t`7 days`;
  if (value === "custom" && dateRangeFrom && dateRangeTo) {
    displayText = formatRangeLabel(
      dateRangeFrom,
      dateRangeTo,
      timeZone,
      i18n.locale,
    );
  } else if (value === "custom") {
    displayText = t`Custom range`;
  }

  const isCustomApplied =
    value === "custom" && Boolean(dateRangeFrom && dateRangeTo);

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="border-dashed font-normal"
          icon={<CalendarIcon className="h-4 w-4" />}
          text={displayText}
          right={<ChevronDown className="h-4 w-4 opacity-50" />}
        />
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <div className="flex">
          <FilterPopoverMenuColumn>
            {TIME_RANGE_PRESET_OPTIONS.map((preset) => (
              <FilterPopoverMenuItem
                key={preset.value}
                selected={draftPreset === preset.value}
                onClick={() => handlePresetSelect(preset.value)}
              >
                {tr(preset.label)}
              </FilterPopoverMenuItem>
            ))}
          </FilterPopoverMenuColumn>
          {draftPreset === "custom" ? (
            <RangeFilterCalendar
              selected={draftRange}
              onSelect={setDraftRange}
              onApply={handleApply}
              onClear={handleClear}
              applyLabel={t`Apply`}
              clearLabel={t`Clear`}
              applyDisabled={!canApply}
              clearDisabled={!isCustomApplied && !hasDraftSelection}
            />
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
