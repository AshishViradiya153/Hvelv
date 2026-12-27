"use client";

import { useSyncExternalStore } from "react";

import { useUserPreferences } from "@/components/providers/UserPreferencesProvider";
import { tzFromPrefs, tzFromPrefsServer } from "@/lib/localization/tz";

const noopSubscribe = () => () => {};

/** SSR-safe zone: server snapshot UTC, client detects browser zone. */
export function useResolvedTimezone(): string {
  const { preferences } = useUserPreferences();

  return useSyncExternalStore(
    noopSubscribe,
    () => tzFromPrefs(preferences),
    () => tzFromPrefsServer(preferences),
  );
}
