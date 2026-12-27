"use client";

import { useCallback, useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

import type { DateRange } from "@hvelv/ui/components/calendar";

import {
  FilterPopoverMenuColumn,
  FilterPopoverMenuItem,
} from "@/components/common/filterPopoverMenu";
import { RangeFilterCalendar } from "@/components/common/rangeFilterCalendar";
import { utcToPicker } from "@/lib/localization/pickerUtc";
import {
  PRESET_IDS,
  presetBounds,
  sortPresets,
  type PresetId,
  type TablePreset,
} from "@/lib/localization/tablePresets";

type RangeFilterWithPresetsProps = {
  timeZone: string;
  draftRange: DateRange | undefined;
  onDraftRangeChange: (range: DateRange | undefined) => void;
  onApply: () => void;
  onClear: () => void;
  onBack: () => void;
  applyLabel: React.ReactNode;
  clearLabel: React.ReactNode;
  applyDisabled?: boolean | undefined;
  clearDisabled?: boolean | undefined;
};

export function RangeFilterWithPresets({
  timeZone,
  draftRange,
  onDraftRangeChange,
  onApply,
  onClear,
  onBack,
  applyLabel,
  clearLabel,
  applyDisabled,
  clearDisabled,
}: RangeFilterWithPresetsProps) {
  const { t } = useLingui();

  const presetOptions = useMemo((): TablePreset[] => {
    const labels: Record<PresetId, string> = {
      today: t`Today`,
      yesterday: t`Yesterday`,
      "7d": t`7 days`,
      "14d": t`14 days`,
      "30d": t`30 days`,
    };
    return sortPresets(
      PRESET_IDS.map((id) => ({
        id,
        label: labels[id],
      })),
    );
  }, [t]);

  const handlePresetSelect = useCallback(
    (presetId: PresetId) => {
      const bounds = presetBounds(presetId, timeZone);
      onDraftRangeChange(utcToPicker(bounds.start, bounds.end, timeZone));
    },
    [onDraftRangeChange, timeZone],
  );

  return (
    <div className="flex">
      <FilterPopoverMenuColumn className="min-h-full justify-between">
        <div className="flex flex-col">
          {presetOptions.map((preset) => (
            <FilterPopoverMenuItem
              key={preset.id}
              onClick={() => handlePresetSelect(preset.id)}
            >
              {preset.label}
            </FilterPopoverMenuItem>
          ))}
        </div>
        <FilterPopoverMenuItem muted onClick={onBack}>
          {t`Back`}
        </FilterPopoverMenuItem>
      </FilterPopoverMenuColumn>
      <RangeFilterCalendar
        selected={draftRange}
        onSelect={onDraftRangeChange}
        onApply={onApply}
        onClear={onClear}
        applyLabel={applyLabel}
        clearLabel={clearLabel}
        applyDisabled={applyDisabled}
        clearDisabled={clearDisabled}
      />
    </div>
  );
}
