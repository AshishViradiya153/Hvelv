import { LOCALE_STORAGE_KEY } from "@/lib/i18n/localeStorage";
import { purgeClientCache } from "@/lib/indexeddb/purge";
import { SIDEBAR_BEHAVIOR_KEY } from "@/lib/sidebarBehavior";

const KEEP_KEYS = ["theme", LOCALE_STORAGE_KEY, SIDEBAR_BEHAVIOR_KEY] as const;

/** The profile is the trust boundary, so clear all of its cached entries. */
export async function clearAppClientStorage(): Promise<void> {
  if (typeof window === "undefined") return;

  try {
    window.sessionStorage.clear();
  } catch {
    /* private mode */
  }

  const keep = new Map<string, string>();
  for (const key of KEEP_KEYS) {
    try {
      const value = window.localStorage.getItem(key);
      if (value != null) keep.set(key, value);
    } catch {
      /* private mode */
    }
  }
  try {
    window.localStorage.clear();
  } catch {
    /* private mode */
  }
  for (const [key, value] of keep) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      /* private mode */
    }
  }

  await purgeClientCache();
}
