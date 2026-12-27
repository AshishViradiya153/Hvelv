import { defined } from "@/lib/defined";
import type { OrgSummary } from "@/lib/types/organization";

const STORAGE_PREFIX = "Hvelv:org-list-chrome";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
type ChromeOrg = Pick<
  OrgSummary,
  "id" | "name" | "slug" | "logo" | "role" | "subscription"
>;
type ChromeEntry = {
  savedAt: number;
  organizations: ChromeOrg[];
};
const listeners = new Set<() => void>();
/** Per-user snapshot cache (Map avoids cross-user clobber). */
const memory = new Map<string, OrgSummary[] | null>();
/** Shared/kiosk devices otherwise keep one entry per login for the session. */
const MAX_MEMORY_USERS = 10;
function rememberInMemory(userId: string, value: OrgSummary[] | null): void {
  memory.delete(userId);
  memory.set(userId, value);
  while (memory.size > MAX_MEMORY_USERS) {
    const oldest = memory.keys().next().value;
    if (oldest === undefined) break;
    memory.delete(oldest);
  }
}
function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}:${userId}`;
}
function sameOrgs(
  a: readonly ChromeOrg[] | null | undefined,
  b: readonly ChromeOrg[] | null | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = defined(a[i]);
    const y = defined(b[i]);
    if (
      x.id !== y.id ||
      x.name !== y.name ||
      x.slug !== y.slug ||
      x.logo !== y.logo ||
      x.role !== y.role ||
      x.subscription?.planKey !== y.subscription?.planKey ||
      x.subscription?.status !== y.subscription?.status
    ) {
      return false;
    }
  }
  return true;
}
function readFromStorage(userId: string): OrgSummary[] | null {
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      organizations?: unknown;
      savedAt?: unknown;
    };
    const orgs = Array.isArray(parsed.organizations)
      ? parsed.organizations.filter(
          (org): org is ChromeOrg =>
            typeof org === "object" &&
            org !== null &&
            typeof (org as { id?: unknown }).id === "string" &&
            typeof (org as { slug?: unknown }).slug === "string" &&
            typeof (org as { name?: unknown }).name === "string",
        )
      : [];
    if (
      orgs.length === 0 ||
      typeof parsed.savedAt !== "number" ||
      Date.now() - parsed.savedAt >= MAX_AGE_MS
    ) {
      window.localStorage.removeItem(storageKey(userId));
      return null;
    }
    return orgs.map((org) => ({
      ...org,
      logo: org.logo ?? null,
    }));
  } catch {
    return null;
  }
}
function emit(): void {
  for (const listener of listeners) listener();
}
let storageListenerAttached = false;
const onStorage = (event: StorageEvent) => {
  if (!event.key?.startsWith(`${STORAGE_PREFIX}:`)) return;
  memory.clear();
  emit();
};

export function subscribeOrgChrome(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  listeners.add(onStoreChange);
  if (!storageListenerAttached) {
    // One listener for all subscribers: N consumers must not each register a
    // storage handler that notifies all N consumers (O(N²) notifications).
    window.addEventListener("storage", onStorage);
    storageListenerAttached = true;
  }
  return () => {
    listeners.delete(onStoreChange);
  };
}
export function getOrgChromeSnapshot(userId: string): OrgSummary[] | null {
  if (typeof window === "undefined" || !userId) return null;
  if (memory.has(userId)) return memory.get(userId) ?? null;
  const organizations = readFromStorage(userId);
  rememberInMemory(userId, organizations);
  return organizations;
}
export function writeOrgChrome(
  userId: string,
  organizations: OrgSummary[],
): void {
  if (typeof window === "undefined" || !userId || organizations.length === 0) {
    return;
  }
  if (memory.has(userId) && sameOrgs(memory.get(userId), organizations)) {
    return;
  }
  try {
    const entry: ChromeEntry = {
      savedAt: Date.now(),
      organizations: organizations.map((org) => ({
        id: org.id,
        name: org.name,
        slug: org.slug,
        logo: org.logo,
        role: org.role,
        subscription: org.subscription,
      })),
    };
    window.localStorage.setItem(storageKey(userId), JSON.stringify(entry));
    rememberInMemory(userId, organizations);
    emit();
  } catch {
    /* quota / private mode */
  }
}
export function clearOrgChrome(userId?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (userId) {
      window.localStorage.removeItem(storageKey(userId));
      memory.delete(userId);
    } else {
      const keys: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key?.startsWith(`${STORAGE_PREFIX}:`)) keys.push(key);
      }
      for (const key of keys) window.localStorage.removeItem(key);
      memory.clear();
    }
    emit();
  } catch {
    // Storage may be unavailable; the in-memory map is enough for this tab.
  }
}
