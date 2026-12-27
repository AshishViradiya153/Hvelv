"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";

import { usePersistPreference } from "./usePersistPreference";

const SYSTEM_VALUE = "system";

type PersistTimezoneOptions = {
  showSuccessToast?: boolean | undefined;
};

export function usePersistTimezone(options: PersistTimezoneOptions = {}) {
  const { showSuccessToast = false } = options;
  const { t } = useLingui();

  const getCurrent = useCallback(
    (stored: string | null) => stored ?? SYSTEM_VALUE,
    [],
  );

  const { currentValue, changeValue, busy } = usePersistPreference({
    prefKey: "timezone",
    // "system" stays the sentinel through normalization so selecting it
    // is a real stored-value change (not a pin of today's detected zone).
    normalize: (value) => value ?? SYSTEM_VALUE,
    getCurrent,
    // Follow-system stored as null; re-detected on every read.
    resolveStored: (value) => (value === SYSTEM_VALUE ? null : value),
    successMessage: t`Time zone saved.`,
    errorMessage: t`Could not save time zone preference`,
    showSuccessToast,
  });

  return {
    currentTimezoneValue: currentValue,
    changeTimezone: changeValue,
    busy,
    systemValue: SYSTEM_VALUE,
  };
}
