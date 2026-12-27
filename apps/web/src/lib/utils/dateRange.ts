import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { rangeInZone } from "@/lib/localization/zonedRange";

export type TimeRangeOption = "7d" | "14d" | "30d" | "custom";

export const TIME_RANGE_PRESET_OPTIONS: {
  value: TimeRangeOption;
  label: MessageDescriptor;
}[] = [
  { value: "7d", label: msg`7 days` },
  { value: "14d", label: msg`14 days` },
  { value: "30d", label: msg`30 days` },
  { value: "custom", label: msg`Custom range` },
];

export interface DateRange {
  start: Date;
  end: Date;
}

export function calculateDateRange(
  option: TimeRangeOption,
  customRange?: DateRange,
  timeZone?: string,
  now: Date = new Date(),
): DateRange {
  return rangeInZone(option, timeZone ?? "UTC", customRange, now);
}
