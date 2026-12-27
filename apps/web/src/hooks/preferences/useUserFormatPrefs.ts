"use client";

import { useMemo } from "react";

import { useUserPreferences } from "@/components/providers/UserPreferencesProvider";
import {
  detectDateFormat,
  detectHour12,
  detectWeekStartsOn,
  isDateFormatPref,
  isTimeFormatPref,
  type ResolvedDateFormat,
  type ResolvedTimeFormat,
} from "@/lib/localization/formatPrefs";

export type UserFormatPrefs = {
  dateFormat: ResolvedDateFormat;
  timeFormat: ResolvedTimeFormat;
  hour12: boolean;
  weekStartsOn: 0 | 1 | 6;
};

/** Stored prefs resolved against detection; null/"system" detects fresh. */
export function useUserFormatPrefs(): UserFormatPrefs {
  const { preferences } = useUserPreferences();

  return useMemo(() => {
    const dateFormat =
      isDateFormatPref(preferences.dateFormat) &&
      preferences.dateFormat !== "system"
        ? preferences.dateFormat
        : detectDateFormat();
    const timeFormat =
      isTimeFormatPref(preferences.timeFormat) &&
      preferences.timeFormat !== "system"
        ? preferences.timeFormat
        : detectHour12()
          ? "hour12"
          : "hour24";
    return {
      dateFormat,
      timeFormat,
      hour12: timeFormat === "hour12",
      // Week start is not a stored pref; always follow the locale.
      weekStartsOn: detectWeekStartsOn(),
    };
  }, [preferences.dateFormat, preferences.timeFormat]);
}
