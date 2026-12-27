"use client";

import { useSyncExternalStore, type ReactNode } from "react";

import { DateTimeProvider } from "@hvelv/ui/context/datetimeContext";

import { useUserPreferences } from "@/components/providers/UserPreferencesProvider";
import { tzFromPrefs, tzFromPrefsServer } from "@/lib/localization/tz";

const noopSubscribe = () => () => {};

export function DateTimePrefsProvider({ children }: { children: ReactNode }) {
  const { preferences } = useUserPreferences();
  const timeZone = useSyncExternalStore(
    noopSubscribe,
    () => tzFromPrefs(preferences),
    () => tzFromPrefsServer(preferences),
  );

  return <DateTimeProvider timeZone={timeZone}>{children}</DateTimeProvider>;
}
