"use client";

import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

import { useUserPreferences } from "@/components/providers/UserPreferencesProvider";
import { useSessionContext } from "@/features/auth/hooks/useSessionContext";
import { updateUserPrefs } from "@/lib/actions/userPrefs";

type PersistPreferenceOptions = {
  prefKey: "timezone" | "language" | "dateFormat" | "timeFormat";
  normalize: (value: string | null) => string;
  getCurrent: (stored: string | null, fallback?: string) => string;
  resolveStored: (value: string) => string | null;
  successMessage: string;
  errorMessage: string;
  fallback?: string | undefined;
  showSuccessToast?: boolean | undefined;
};

export function usePersistPreference(options: PersistPreferenceOptions) {
  const {
    prefKey,
    normalize,
    getCurrent,
    resolveStored,
    successMessage,
    errorMessage,
    fallback,
    showSuccessToast = false,
  } = options;
  const { preferences, updatePreferences, revalidatePreferences } =
    useUserPreferences();
  const { isAuthenticated, isLoading: sessionLoading } = useSessionContext();
  const [busy, setBusy] = useState(false);

  const storedValue = preferences[prefKey];

  const currentValue = useMemo(
    () => getCurrent(storedValue ?? null, fallback),
    [storedValue, getCurrent, fallback],
  );

  const changeValue = useCallback(
    async (nextRaw: string | null) => {
      if (nextRaw == null) return;

      const next = normalize(nextRaw);
      if (next === currentValue) return;

      const previousStored = storedValue ?? null;
      const nextStored = resolveStored(next);
      setBusy(true);
      try {
        await updatePreferences({ [prefKey]: nextStored });

        if (!isAuthenticated || sessionLoading) return;

        const res = await updateUserPrefs({ [prefKey]: nextStored });
        if (!res.success) {
          throw new Error(res.error);
        }
        if (showSuccessToast) {
          toast.success(successMessage);
        }
      } catch (err) {
        await updatePreferences({ [prefKey]: previousStored });
        void revalidatePreferences();
        toast.error(err instanceof Error ? err.message : errorMessage);
      } finally {
        setBusy(false);
      }
    },
    [
      currentValue,
      storedValue,
      updatePreferences,
      revalidatePreferences,
      isAuthenticated,
      sessionLoading,
      showSuccessToast,
      prefKey,
      normalize,
      resolveStored,
      successMessage,
      errorMessage,
    ],
  );

  return {
    currentValue,
    changeValue,
    busy,
  };
}
