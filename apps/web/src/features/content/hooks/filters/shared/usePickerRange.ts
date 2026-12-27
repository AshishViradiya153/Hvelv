"use client";

import { useCallback, useState } from "react";

import type { DateRange } from "@hvelv/ui/components/calendar";

import { utcFromPicker } from "@/lib/localization/pickerUtc";

export function usePickerRange() {
  const [draftRange, setDraftRange] = useState<DateRange | undefined>();

  const resetDraft = useCallback(() => {
    setDraftRange(undefined);
  }, []);

  const initDraft = useCallback((range: DateRange | undefined) => {
    setDraftRange(range);
  }, []);

  const commitDraft = useCallback(
    (timeZone: string): { fromIso: string; toIso: string } | null => {
      if (!draftRange) return null;
      return utcFromPicker(draftRange, timeZone);
    },
    [draftRange],
  );

  const canApply = Boolean(draftRange?.from);
  const hasDraftSelection = canApply;

  return {
    draftRange,
    setDraftRange,
    resetDraft,
    initDraft,
    commitDraft,
    canApply,
    hasDraftSelection,
  };
}
