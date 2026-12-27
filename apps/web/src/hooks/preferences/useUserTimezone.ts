"use client";

import { useMemo, useSyncExternalStore } from "react";

import { useUserPreferences } from "@/components/providers/UserPreferencesProvider";
import {
  detectTz,
  isSystemTz,
  tzFromPrefs,
  tzFromPrefsServer,
} from "@/lib/localization/tz";

const noopSubscribe = () => () => {};

export function useUserTimezone() {
  const { preferences } = useUserPreferences();

  // Server snapshot: UTC (never the host zone).
  const userTimezone = useSyncExternalStore(
    noopSubscribe,
    () => tzFromPrefs(preferences),
    () => tzFromPrefsServer(preferences),
  );
  const systemTimeZone = useSyncExternalStore(
    noopSubscribe,
    () => detectTz(),
    () => "UTC",
  );

  return useMemo(
    () => ({
      userTimezone,
      isSystemTz: isSystemTz(preferences),
      systemTimeZone,
    }),
    [preferences, userTimezone, systemTimeZone],
  );
}
