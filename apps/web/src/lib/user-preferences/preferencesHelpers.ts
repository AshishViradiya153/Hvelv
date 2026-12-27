import type { UserPreferences } from "@/components/providers/UserPreferencesProvider";
import type { DataroomNewContentPolicy } from "@/features/datarooms/shared/rooms/newContentPolicyTypes";
import type { RemotePrefsPayload } from "@/hooks/query/useRemotePrefs";
import { normalizeLocale } from "@/lib/i18n/normalizeLocale";
import {
  isDateFormatPref,
  isTimeFormatPref,
} from "@/lib/localization/formatPrefs";
import { normalizeTimeZone } from "@/lib/localization/tz";

const DEFAULT_POLICY: DataroomNewContentPolicy = "AUTO_INCLUDE";

export function remoteToPrefs(
  remotePrefsPayload: RemotePrefsPayload,
): UserPreferences {
  return {
    // Canonical spelling; `null` = follow-system.
    timezone: remotePrefsPayload.timezone
      ? (normalizeTimeZone(remotePrefsPayload.timezone) ?? null)
      : null,
    language:
      remotePrefsPayload.language !== null
        ? normalizeLocale(remotePrefsPayload.language)
        : null,
    dateFormat: isDateFormatPref(remotePrefsPayload.dateFormat)
      ? remotePrefsPayload.dateFormat
      : null,
    timeFormat: isTimeFormatPref(remotePrefsPayload.timeFormat)
      ? remotePrefsPayload.timeFormat
      : null,
  };
}

export function prefsToRemote(
  userPreferences: UserPreferences,
  policy: DataroomNewContentPolicy = DEFAULT_POLICY,
): RemotePrefsPayload {
  return {
    timezone: userPreferences.timezone,
    language: userPreferences.language,
    dateFormat: userPreferences.dateFormat,
    timeFormat: userPreferences.timeFormat,
    dataroomNewContentPermissionPolicy: policy,
  };
}

export function applyUserPrefsPatch(
  base: UserPreferences,
  patch: Partial<UserPreferences>,
): UserPreferences {
  const next: UserPreferences = { ...base, ...patch };
  if (patch.language !== undefined) {
    next.language =
      patch.language !== null ? normalizeLocale(patch.language) : null;
  }
  return next;
}

export function applyRemotePatch(
  prev: RemotePrefsPayload,
  patch: Partial<UserPreferences>,
): RemotePrefsPayload {
  return {
    ...prev,
    ...(patch.timezone !== undefined && { timezone: patch.timezone }),
    ...(patch.language !== undefined && { language: patch.language }),
    ...(patch.dateFormat !== undefined && { dateFormat: patch.dateFormat }),
    ...(patch.timeFormat !== undefined && { timeFormat: patch.timeFormat }),
  };
}
