"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";

import { SOURCE_LOCALE } from "@hvelv/shared/lib/i18n/appLocales";

import { normalizeLocale } from "@/lib/i18n/normalizeLocale";

import { usePersistPreference } from "./usePersistPreference";

type PersistLanguageOptions = {
  showSuccessToast?: boolean | undefined;
};

export function usePersistLanguage(options: PersistLanguageOptions = {}) {
  const { showSuccessToast = false } = options;
  const { t } = useLingui();

  const getCurrent = useCallback(
    (stored: string | null) =>
      stored != null ? normalizeLocale(stored) : SOURCE_LOCALE,
    [],
  );

  const normalize = useCallback(
    (value: string | null) => normalizeLocale(value ?? SOURCE_LOCALE),
    [],
  );

  const { currentValue, changeValue, busy } = usePersistPreference({
    prefKey: "language",
    normalize,
    getCurrent,
    resolveStored: (value) => value,
    successMessage: t`Language saved.`,
    errorMessage: t`Could not save language preference`,
    showSuccessToast,
  });

  return { currentLanguage: currentValue, changeLanguage: changeValue, busy };
}
