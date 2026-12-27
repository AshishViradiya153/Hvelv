import { safeDestr } from "destr";

import { tabHref } from "@/features/organization/shell/tabTarget";
import {
  MAX_PINNED,
  PINS_STORAGE_KEY,
  PINS_STORAGE_VERSION,
  TAB_BAR_VISIBLE_KEY,
  type Tab,
  type TabLabel,
  type TabTarget,
} from "@/features/organization/shell/types";

/** Only identity is persisted; hrefs are recomputed and labels cannot round-trip. */

interface StoredPin {
  o: string;
  t: TabTarget;
  l: TabLabel;
}

interface StoredPinFile {
  v: number;
  pins: StoredPin[];
}

export function pinsStorageKey(userId: string, organizationId: string): string {
  return `${PINS_STORAGE_KEY}:v${PINS_STORAGE_VERSION}:${userId}:${organizationId}`;
}

function readJson(key: string): unknown {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? safeDestr<unknown>(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota exceeded / private mode - pins won't persist.
  }
}

function boundedString(value: unknown, max = 512): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
}

function parseTarget(value: unknown): TabTarget | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;

  switch (raw["kind"]) {
    case "document": {
      const documentId = boundedString(raw["documentId"], 128);
      if (!documentId) return null;
      const dataroomId = boundedString(raw["dataroomId"], 128);
      return dataroomId
        ? { kind: "document", documentId, dataroomId }
        : { kind: "document", documentId };
    }
    case "org-folder": {
      const folderId = boundedString(raw["folderId"], 128);
      if (!folderId) return null;
      const contentFilter = boundedString(raw["contentFilter"], 32);
      return {
        kind: "org-folder",
        folderId,
        contentFilter: contentFilter === "deleted" ? "deleted" : "organization",
      };
    }
    case "personal-folder": {
      const folderId = boundedString(raw["folderId"], 128);
      if (!folderId) return null;
      return { kind: "personal-folder", folderId };
    }
    case "dataroom-folder": {
      const folderId = boundedString(raw["folderId"], 128);
      const dataroomId = boundedString(raw["dataroomId"], 128);
      if (!folderId || !dataroomId) return null;
      return { kind: "dataroom-folder", folderId, dataroomId };
    }
    case "link": {
      const linkId = boundedString(raw["linkId"], 128);
      return linkId ? { kind: "link", linkId } : null;
    }
    default:
      return null;
  }
}

function parseLabel(value: unknown): TabLabel | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  if (raw["status"] === "unresolved") return { status: "unresolved" };
  if (raw["status"] !== "resolved") return null;
  const name = boundedString(raw["name"]);
  if (!name) return null;
  const icon = boundedString(raw["icon"], 128);
  return icon
    ? { status: "resolved", name, icon }
    : { status: "resolved", name };
}

/** `stale` is session state; never write it to storage. */
function persistedLabel(label: TabLabel): TabLabel {
  if (label.status !== "resolved") return label;
  return label.icon
    ? { status: "resolved", name: label.name, icon: label.icon }
    : { status: "resolved", name: label.name };
}

/** A persisted label is displayable but must be revalidated once per load. */
export function markPinsStale(tabs: Tab[]): Tab[] {
  return tabs.map((tab) =>
    tab.label.status === "resolved"
      ? { ...tab, label: { ...tab.label, stale: true } }
      : tab,
  );
}

/** Change-detection form: a stale flag or a confirmed-same name is not a write. */
export function pinsSignature(tabs: Tab[]): string {
  return JSON.stringify(
    tabs.map((tab) => ({ ...tab, label: persistedLabel(tab.label) })),
  );
}

export function readPins(key: string, organizationSlug: string): Tab[] {
  const file = readJson(key) as Partial<StoredPinFile> | null;
  if (!file || file.v !== PINS_STORAGE_VERSION) return [];
  if (!Array.isArray(file.pins)) return [];

  const tabs: Tab[] = [];
  const seen = new Set<string>();

  for (const entry of file.pins) {
    if (tabs.length >= MAX_PINNED) break;
    // The stored file is untrusted: a hand-edited entry can be null.
    const rawEntry: unknown = entry;
    if (rawEntry === null || typeof rawEntry !== "object") continue;

    const raw = rawEntry as Partial<StoredPin>;
    if (raw.o !== organizationSlug) continue;

    const target = parseTarget(raw.t);
    const label = parseLabel(raw.l);
    if (!target || !label) continue;

    const href = tabHref(organizationSlug, target);
    if (seen.has(href)) continue;
    seen.add(href);
    tabs.push({ href, organizationSlug, target, label });
  }

  return tabs;
}

export function writePins(
  key: string,
  organizationSlug: string,
  tabs: Tab[],
): void {
  const pins: StoredPin[] = [];
  const seen = new Set<string>();

  for (const tab of tabs) {
    if (pins.length >= MAX_PINNED) break;
    if (tab.organizationSlug !== organizationSlug) continue;
    if (seen.has(tab.href)) continue;
    seen.add(tab.href);
    pins.push({
      o: tab.organizationSlug,
      t: tab.target,
      l: persistedLabel(tab.label),
    });
  }

  writeJson(key, { v: PINS_STORAGE_VERSION, pins } satisfies StoredPinFile);
}

export function readTabBarVisible(): boolean {
  return readJson(TAB_BAR_VISIBLE_KEY) !== false;
}

export function writeTabBarVisible(visible: boolean): void {
  writeJson(TAB_BAR_VISIBLE_KEY, visible);
}
