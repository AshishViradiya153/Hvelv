"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";

import { usePersistPreference } from "./usePersistPreference";

export type FormatPrefKey = "dateFormat" | "timeFormat";

const SYSTEM_VALUE = "system";

// "system" persists as null (re-detected on read); explicit values stored as-is.
export function usePersistFormatPreference(prefKey: FormatPrefKey) {
  const { t } = useLingui();
  const getCurrent = useCallback(
    (stored: string | null) => stored ?? SYSTEM_VALUE,
    [],
  );
  const normalize = useCallback(
    (value: string | null) => value ?? SYSTEM_VALUE,
    [],
  );
  const resolveStored = useCallback(
    (value: string) => (value === SYSTEM_VALUE ? null : value),
    [],
  );

  const { currentValue, changeValue, busy } = usePersistPreference({
    prefKey,
    normalize,
    getCurrent,
    resolveStored,
    successMessage: t`Format preference saved.`,
    errorMessage: t`Could not save format preference`,
    showSuccessToast: true,
  });

  return { currentValue, changeValue, busy, systemValue: SYSTEM_VALUE };
}
