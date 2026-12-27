"use client";

import { Calendar, type DateRange } from "@hvelv/ui/components/calendar";

import { useUserFormatPrefs } from "@/hooks/preferences/useUserFormatPrefs";

type RangeFilterCalendarProps = {
  selected: DateRange | undefined;
  onSelect: (range: DateRange | undefined) => void;
  onApply: () => void;
  onClear: () => void;
  applyLabel: React.ReactNode;
  clearLabel: React.ReactNode;
  applyDisabled?: boolean | undefined;
  clearDisabled?: boolean | undefined;
};

export function RangeFilterCalendar({
  selected,
  onSelect,
  onApply,
  onClear,
  applyLabel,
  clearLabel,
  applyDisabled,
  clearDisabled,
}: RangeFilterCalendarProps) {
  const { weekStartsOn } = useUserFormatPrefs();
  return (
    <Calendar
      mode="range"
      selected={selected}
      onSelect={onSelect}
      weekStartsOn={weekStartsOn}
      numberOfMonths={2}
      captionLayout="dropdown"
      onApply={onApply}
      applyDisabled={applyDisabled}
      applyLabel={applyLabel}
      onClear={onClear}
      clearLabel={clearLabel}
      clearDisabled={clearDisabled}
    />
  );
}
