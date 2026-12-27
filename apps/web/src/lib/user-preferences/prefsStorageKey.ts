/** Guest/local prefs mirror - bump `:vN` when the stored shape changes. */
const PREFS_KEY = "user-preferences:v1";

export function readPrefsRaw(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(PREFS_KEY);
  } catch {
    return null;
  }
}

export function writePrefsRaw(value: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PREFS_KEY, value);
  } catch {
    /* quota / private mode */
  }
}
