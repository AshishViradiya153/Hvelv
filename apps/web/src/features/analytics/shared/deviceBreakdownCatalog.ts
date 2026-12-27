import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

export interface BreakdownCatalogEntry {
  label: MessageDescriptor;
  color: string;
  aliases: readonly string[];
}

export type DeviceCatalogKey =
  "monitor" | "laptop" | "mobile" | "tablet" | "other";
export type OsCatalogKey =
  "macos" | "windows" | "linux" | "ios" | "android" | "other";
export type BrowserCatalogKey =
  "chrome" | "safari" | "firefox" | "edge" | "opera" | "other";

export const DEVICE_CATALOG: Record<DeviceCatalogKey, BreakdownCatalogEntry> = {
  monitor: {
    label: msg`Monitor`,
    color: "var(--chart-1)",
    aliases: ["monitor"],
  },
  laptop: {
    label: msg`Laptop`,
    color: "var(--chart-2)",
    aliases: ["laptop", "notebook"],
  },
  mobile: {
    label: msg`Mobile`,
    color: "var(--chart-3)",
    aliases: ["mobile", "phone"],
  },
  tablet: {
    label: msg`Tablet`,
    color: "var(--chart-4)",
    aliases: ["tablet", "ipad"],
  },
  other: { label: msg`Other`, color: "var(--chart-5)", aliases: [] },
};

export const OS_CATALOG: Record<OsCatalogKey, BreakdownCatalogEntry> = {
  macos: {
    label: msg`macOS`,
    color: "#8E8E93",
    aliases: ["mac", "darwin"],
  },
  windows: { label: msg`Windows`, color: "#0078D4", aliases: ["windows"] },
  linux: {
    label: msg`Linux`,
    color: "#FCB434",
    aliases: [
      "linux",
      "ubuntu",
      "debian",
      "fedora",
      "mint",
      "centos",
      "red hat",
    ],
  },
  ios: {
    label: msg`iOS`,
    color: "#007AFF",
    aliases: ["ios", "iphone", "ipad"],
  },
  android: { label: msg`Android`, color: "#3DDC84", aliases: ["android"] },
  other: { label: msg`Other`, color: "#9CA3AF", aliases: [] },
};

export const BROWSER_CATALOG: Record<BrowserCatalogKey, BreakdownCatalogEntry> =
  {
    chrome: {
      label: msg`Chrome`,
      color: "#4285F4",
      aliases: ["chrome", "chromium"],
    },
    safari: { label: msg`Safari`, color: "#0A84FF", aliases: ["safari"] },
    firefox: { label: msg`Firefox`, color: "#FF7139", aliases: ["firefox"] },
    edge: { label: msg`Edge`, color: "#0078D4", aliases: ["edge"] },
    opera: { label: msg`Opera`, color: "#FF1B2B", aliases: ["opera"] },
    other: { label: msg`Other`, color: "#9CA3AF", aliases: [] },
  };

export function catalogRows<K extends string>(
  catalog: Record<K, BreakdownCatalogEntry>,
): { key: K; label: MessageDescriptor }[] {
  return Object.entries<BreakdownCatalogEntry>(catalog).map(([key, entry]) => ({
    key: key as K,
    label: entry.label,
  }));
}

export function catalogColors<K extends string>(
  catalog: Record<K, BreakdownCatalogEntry>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries<BreakdownCatalogEntry>(catalog).map(([key, entry]) => [
      key,
      entry.color,
    ]),
  );
}

/** Substring match; check order matters because aliases overlap. */
export function matchesAlias(
  value: string,
  aliases: readonly string[],
): boolean {
  return aliases.some((alias) => value.includes(alias));
}
