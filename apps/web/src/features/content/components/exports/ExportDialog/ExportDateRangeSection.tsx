"use client";

import { Trans } from "@lingui/react/macro";

import { Calendar, type DateRange } from "@hvelv/ui/components/calendar";
import { RadioGroup, RadioGroupItem } from "@hvelv/ui/components/radioGroup";

import {
  DATE_PRESETS,
  type DatePreset,
} from "@/features/content/shared/exports/exportDatePresets.ts";

interface ExportDateRangeSectionProps {
  preset: DatePreset;
  onPresetChange: (preset: DatePreset) => void;
  presetNames: Record<DatePreset, string>;
  sideLabels: Partial<Record<DatePreset, string>>;
  customLabel: string | null;
  customRange: DateRange | undefined;
  onCustomRangeChange: (range: DateRange | undefined) => void;
  timezone: string;
  zoneLabel: string;
}

export function ExportDateRangeSection({
  preset,
  onPresetChange,
  presetNames,
  sideLabels,
  customLabel,
  customRange,
  onCustomRangeChange,
  timezone,
  zoneLabel,
}: ExportDateRangeSectionProps) {
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <h3
          id="export-date-heading"
          className="text-foreground text-sm font-medium"
        >
          <Trans>Date range</Trans>
        </h3>
        <span
          className="text-muted-foreground truncate text-xs tabular-nums"
          title={timezone}
        >
          {zoneLabel}
        </span>
      </div>
      <RadioGroup
        value={preset}
        onValueChange={(v) => onPresetChange(v as DatePreset)}
        aria-labelledby="export-date-heading"
        className="gap-0"
      >
        {DATE_PRESETS.map((id) => {
          const side = id === "custom" ? customLabel : sideLabels[id];
          return (
            <label
              key={id}
              htmlFor={`export-date-${id}`}
              className="flex cursor-pointer items-center gap-2.5 py-1.5"
            >
              <RadioGroupItem value={id} id={`export-date-${id}`} />
              <span className="text-foreground flex-1 text-sm">
                {presetNames[id]}
              </span>
              {side ? (
                <span className="text-muted-foreground text-xs tabular-nums">
                  {side}
                </span>
              ) : null}
            </label>
          );
        })}
      </RadioGroup>

      {preset === "custom" ? (
        <Calendar
          mode="range"
          selected={customRange}
          onSelect={onCustomRangeChange}
          numberOfMonths={1}
          captionLayout="dropdown"
          className="mx-auto"
        />
      ) : null}
    </section>
  );
}
