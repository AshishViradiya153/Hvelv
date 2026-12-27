"use client";

import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useSessionContext } from "@/features/auth/hooks/useSessionContext";
import { useRemotePrefs } from "@/hooks/query/useRemotePrefs";
import {
  normalizeLocale,
  resolveStoredLanguage,
} from "@/lib/i18n/normalizeLocale";
import {
  isDateFormatPref,
  isTimeFormatPref,
} from "@/lib/localization/formatPrefs";
import { normalizeTimeZone } from "@/lib/localization/tz";
import {
  applyRemotePatch,
  applyUserPrefsPatch,
  prefsToRemote,
  remoteToPrefs,
} from "@/lib/user-preferences/preferencesHelpers";
import {
  readPrefsRaw,
  writePrefsRaw,
} from "@/lib/user-preferences/prefsStorageKey";

import { useLocaleActivation } from "./LinguiClientProvider";

export interface UserPreferences {
  timezone: string | null;
  language: string | null;
  dateFormat: string | null;
  timeFormat: string | null;
}

const defaultPreferences: UserPreferences = {
  timezone: null,
  language: null,
  dateFormat: null,
  timeFormat: null,
};

function readStoredPreferences(): UserPreferences {
  if (typeof window === "undefined") return defaultPreferences;
  try {
    const raw = readPrefsRaw();
    if (!raw) return defaultPreferences;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return defaultPreferences;
    }
    const record = parsed as Record<string, unknown>;
    const lang =
      typeof record["language"] === "string" ? record["language"] : null;
    return {
      // Per-field guards: one corrupt field must not discard all prefs.
      timezone:
        typeof record["timezone"] === "string"
          ? (normalizeTimeZone(record["timezone"]) ?? null)
          : null,
      language: lang != null ? normalizeLocale(lang) : null,
      dateFormat:
        typeof record["dateFormat"] === "string" &&
        isDateFormatPref(record["dateFormat"])
          ? record["dateFormat"]
          : null,
      timeFormat:
        typeof record["timeFormat"] === "string" &&
        isTimeFormatPref(record["timeFormat"])
          ? record["timeFormat"]
          : null,
    };
  } catch {
    return defaultPreferences;
  }
}

interface UserPreferencesContextType {
  preferences: UserPreferences;
  isLoading: boolean;
  updatePreferences: (updates: Partial<UserPreferences>) => Promise<void>;
  revalidatePreferences: () => Promise<unknown>;
}

const UserPreferencesContext = createContext<
  UserPreferencesContextType | undefined
>(undefined);

export function UserPreferencesProvider({ children }: { children: ReactNode }) {
  const { activateLocale, locale } = useLocaleActivation();
  const { isAuthenticated, isLoading: sessionLoading } = useSessionContext();
  const [guestBaseline, setGuestBaseline] = useState<UserPreferences>(() =>
    typeof window === "undefined"
      ? defaultPreferences
      : readStoredPreferences(),
  );
  const prevAuthenticatedRef = useRef<boolean | null>(null);
  const guestBaselineRef = useRef(guestBaseline);

  useEffect(() => {
    guestBaselineRef.current = guestBaseline;
  }, [guestBaseline]);

  const remoteEnabled = isAuthenticated && !sessionLoading;
  const {
    data: remotePrefs,
    setRemotePrefs,
    refetch,
    isPending: remoteIsPending,
  } = useRemotePrefs(remoteEnabled);

  const preferences = useMemo(() => {
    if (!remoteEnabled) return guestBaseline;
    if (remotePrefs === undefined) return guestBaseline;
    return remoteToPrefs(remotePrefs);
  }, [remoteEnabled, remotePrefs, guestBaseline]);

  const syncLanguageFromUpdates = useCallback(
    async (updates: Partial<UserPreferences>) => {
      if (updates.language === undefined) return;
      await activateLocale(resolveStoredLanguage(updates.language ?? null));
    },
    [activateLocale],
  );

  useEffect(() => {
    if (remoteEnabled) return;
    writePrefsRaw(JSON.stringify(preferences));
  }, [preferences, remoteEnabled]);

  useEffect(() => {
    if (sessionLoading || isAuthenticated) return;
    const target = guestBaseline.language;
    if (!target || target === locale) return;
    void activateLocale(target);
  }, [
    sessionLoading,
    isAuthenticated,
    activateLocale,
    locale,
    guestBaseline.language,
  ]);

  const remoteLanguage = remotePrefs?.language;
  useEffect(() => {
    if (!remoteEnabled || remotePrefs === undefined) return;
    const target = remoteLanguage
      ? resolveStoredLanguage(remoteLanguage)
      : locale;
    if (target === locale) return;
    void activateLocale(target);
  }, [remoteEnabled, remotePrefs, remoteLanguage, locale, activateLocale]);

  useEffect(() => {
    const prev = prevAuthenticatedRef.current;
    prevAuthenticatedRef.current = isAuthenticated;

    if (prev !== true || isAuthenticated) return;

    const storedPrefs = readStoredPreferences();
    startTransition(() => {
      setGuestBaseline(storedPrefs);
    });
    const target = storedPrefs.language;
    if (target && target !== locale) {
      void activateLocale(target);
    }
  }, [isAuthenticated, activateLocale, locale]);

  const updatePreferences = useCallback(
    async (updates: Partial<UserPreferences>) => {
      if (!remoteEnabled) {
        startTransition(() => {
          setGuestBaseline((g) => applyUserPrefsPatch(g, updates));
        });
        await syncLanguageFromUpdates(updates);
        return;
      }

      await setRemotePrefs((prevRemote) => {
        if (!prevRemote) {
          const base = applyUserPrefsPatch(guestBaselineRef.current, updates);
          return prefsToRemote(base);
        }
        return applyRemotePatch(prevRemote, updates);
      });

      startTransition(() => {
        setGuestBaseline((g) => applyUserPrefsPatch(g, updates));
      });

      await syncLanguageFromUpdates(updates);
    },
    [remoteEnabled, setRemotePrefs, syncLanguageFromUpdates],
  );

  const revalidatePreferences = useCallback(() => refetch(), [refetch]);

  const isLoading = Boolean(
    remoteEnabled && remoteIsPending && remotePrefs === undefined,
  );

  const value = useMemo(
    () => ({
      preferences,
      isLoading,
      updatePreferences,
      revalidatePreferences,
    }),
    [preferences, isLoading, updatePreferences, revalidatePreferences],
  );

  return (
    <UserPreferencesContext.Provider value={value}>
      {children}
    </UserPreferencesContext.Provider>
  );
}

export function useUserPreferences() {
  const context = useContext(UserPreferencesContext);
  if (context === undefined) {
    throw new Error(
      "useUserPreferences must be used within a UserPreferencesProvider",
    );
  }
  return context;
}
