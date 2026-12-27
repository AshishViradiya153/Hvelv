import { formatInTimeZone } from "date-fns-tz";

import { dateTimeFormat } from "@hvelv/shared/lib/intlDateTimeFormat";

import type { UserPreferences } from "@/components/providers/UserPreferencesProvider";
import { allIanaTz } from "@/lib/constants/ianaTz";

export type TzOption = {
  label: string;
  value: string;
};

export const SYSTEM_TIMEZONE_SENTINEL = "system";

const ALL_IANA_TZ = allIanaTz();
const VALID_IANA_TZ = new Set<string>(ALL_IANA_TZ);

// Lowercased name -> zone as listed by the zone snapshot.
const CANONICAL_BY_LOWER = new Map<string, string>();
for (const zone of ALL_IANA_TZ) {
  CANONICAL_BY_LOWER.set(zone.toLowerCase(), zone);
}
CANONICAL_BY_LOWER.set("utc", "UTC");
CANONICAL_BY_LOWER.set("gmt", "GMT");

const canonicalTzCache = new Map<string, string | undefined>();

/** Runtime-ICU canonical zone for accepted input; undefined when rejected. */
export function canonicalIanaTz(timeZone: string): string | undefined {
  if (canonicalTzCache.has(timeZone)) return canonicalTzCache.get(timeZone);
  let canonical: string | undefined;
  try {
    canonical = new Intl.DateTimeFormat("en-US", { timeZone }).resolvedOptions()
      .timeZone;
  } catch {
    canonical = undefined;
  }
  if (canonical !== undefined) canonicalTzCache.set(timeZone, canonical);
  return canonical;
}

/** Canonical zone for accepted input; undefined for empty/"system"/invalid. */
export function normalizeTimeZone(
  value: string | null | undefined,
): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.toLowerCase() === SYSTEM_TIMEZONE_SENTINEL) {
    return undefined;
  }
  if (VALID_IANA_TZ.has(trimmed)) {
    return canonicalIanaTz(trimmed) ?? trimmed;
  }
  const canonical = CANONICAL_BY_LOWER.get(trimmed.toLowerCase());
  if (canonical) return canonicalIanaTz(canonical) ?? canonical;
  return canonicalIanaTz(trimmed);
}

/** Valid explicit zone (aliases and case variants count; `"system"` does not). */
export function isValidIanaTz(timeZone: string): boolean {
  return normalizeTimeZone(timeZone) !== undefined;
}

export function detectTz(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zone && zone.length > 0 ? zone : "UTC";
  } catch {
    return "UTC";
  }
}

/** `null`/`"system"` = detected zone; stale zones fall back (Intl throws). */
export function tzFromPrefs(
  preferences: Pick<UserPreferences, "timezone">,
): string {
  const stored = preferences.timezone?.trim();
  if (!stored || stored.toLowerCase() === SYSTEM_TIMEZONE_SENTINEL) {
    return detectTz();
  }
  return normalizeTimeZone(stored) ?? detectTz();
}

/** Server side `null`/`"system"` falls back to UTC: the server's zone is meaningless to the user. */
export function tzFromPrefsServer(
  preferences: Pick<UserPreferences, "timezone">,
): string {
  const stored = preferences.timezone?.trim();
  if (!stored || stored.toLowerCase() === SYSTEM_TIMEZONE_SENTINEL) {
    return "UTC";
  }
  return normalizeTimeZone(stored) ?? "UTC";
}

export function isSystemTz(
  preferences: Pick<UserPreferences, "timezone">,
): boolean {
  const stored = preferences.timezone?.trim();
  return !stored || stored.toLowerCase() === SYSTEM_TIMEZONE_SENTINEL;
}

/** Calendar date key (YYYY-MM-DD) for grouping in the user's time zone. */
export function zonedDateKey(
  instant: Date | string | number,
  timeZone: string,
): string {
  return formatInTimeZone(instant, timeZone, "yyyy-MM-dd");
}

export function tzAbbrev(instant: Date, timeZone: string): string {
  const parts = dateTimeFormat("en", {
    timeZoneName: "short",
    timeZone,
  }).formatToParts(instant);

  const zonePart = parts.find((part) => part.type === "timeZoneName");
  return zonePart?.value ?? timeZone;
}

export function tzFromQuery(
  timeZone: string | null | undefined,
): { timeZone: string } | { error: string } {
  const trimmed = timeZone?.trim() || "UTC";
  const resolved = normalizeTimeZone(trimmed);
  if (!resolved) {
    return { error: `Invalid timezone: ${trimmed}` };
  }
  return { timeZone: resolved };
}
