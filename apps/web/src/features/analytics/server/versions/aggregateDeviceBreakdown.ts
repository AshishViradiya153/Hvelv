import "server-only";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import type {
  BreakdownSlice,
  DeviceBreakdown,
} from "@/features/analytics/schemas/deviceBreakdown";
import {
  roundPct,
  type VersionBreakdownRow,
} from "@/features/analytics/server/versions/breakdown";
import {
  BROWSER_CATALOG,
  catalogRows,
  DEVICE_CATALOG,
  OS_CATALOG,
  type BrowserCatalogKey,
  type DeviceCatalogKey,
  type OsCatalogKey,
} from "@/features/analytics/shared/deviceBreakdownCatalog";

const DEVICE_KEYS: DeviceCatalogKey[] = catalogRows(DEVICE_CATALOG).map(
  (row) => row.key,
);

function normalizeDevice(
  raw: string | null | undefined,
  tr: MsgTr,
): { key: DeviceCatalogKey; label: string } {
  const value = (raw ?? "").trim().toLowerCase();
  switch (value) {
    case "desktop":
    case "monitor":
      return { key: "monitor", label: tr(DEVICE_CATALOG.monitor.label) };
    case "laptop":
    case "notebook":
      return { key: "laptop", label: tr(DEVICE_CATALOG.laptop.label) };
    case "mobile":
    case "phone":
    case "handset":
    case "smartphone":
      return { key: "mobile", label: tr(DEVICE_CATALOG.mobile.label) };
    case "tablet":
    case "ipad":
      return { key: "tablet", label: tr(DEVICE_CATALOG.tablet.label) };
    default:
      return { key: "other", label: tr(DEVICE_CATALOG.other.label) };
  }
}

const OS_ALIASES: Record<string, OsCatalogKey> = {
  "mac os": "macos",
  ios: "ios",
};

function catalogKey<K extends string>(
  catalog: Record<K, { aliases: readonly string[] }>,
  value: string,
): K | undefined {
  if (Object.prototype.hasOwnProperty.call(catalog, value)) return value as K;
  return (Object.keys(catalog) as K[]).find((key) =>
    catalog[key].aliases.includes(value),
  );
}

function normalizeOs(
  raw: string | null | undefined,
  tr: MsgTr,
): { key: string; label: string } {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || trimmed.toLowerCase() === "unknown") {
    return { key: "other", label: tr(OS_CATALOG.other.label) };
  }
  const value = trimmed.toLowerCase();
  const hit = OS_ALIASES[value] ?? catalogKey(OS_CATALOG, value);
  if (hit) return { key: hit, label: tr(OS_CATALOG[hit].label) };
  return { key: value, label: trimmed };
}

function normalizeBrowser(
  raw: string | null | undefined,
  tr: MsgTr,
): { key: string; label: string } {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || trimmed.toLowerCase() === "unknown") {
    return { key: "other", label: tr(BROWSER_CATALOG.other.label) };
  }
  const value = trimmed.toLowerCase();
  const known: { match: boolean; key: BrowserCatalogKey }[] = [
    { match: value === "mobile safari", key: "safari" },
    {
      match: value === "mobile chrome" || value === "chrome mobile",
      key: "chrome",
    },
    {
      match: value === "mobile firefox" || value === "firefox ios",
      key: "firefox",
    },
    {
      match:
        value === "opera" ||
        value === "opera mini" ||
        value === "opera touch" ||
        value === "opera mobile",
      key: "opera",
    },
  ];
  const hit =
    known.find((entry) => entry.match)?.key ??
    catalogKey(BROWSER_CATALOG, value);
  if (hit) return { key: hit, label: tr(BROWSER_CATALOG[hit].label) };
  return { key: value, label: trimmed };
}

function toItems(
  counts: Map<string, { label: string; count: number }>,
  total: number,
  tr: MsgTr,
  maxRows = 5,
): BreakdownSlice[] {
  const otherLabel = tr(DEVICE_CATALOG.other.label);
  const sorted = Array.from(counts.entries())
    .map(([key, { label, count }]) => ({ key, label, count }))
    // Same rule as devices: a zero-weight page/slice is not a category.
    .filter((row) => row.count !== 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  const naturalOtherCount = sorted
    .filter((row) => row.key === "other")
    .reduce((sum, row) => sum + row.count, 0);
  const ranked = sorted.filter((row) => row.key !== "other");

  if (ranked.length + (naturalOtherCount > 0 ? 1 : 0) <= maxRows) {
    return [
      ...ranked.map((row) => ({ ...row, pct: roundPct(row.count, total) })),
      ...(naturalOtherCount > 0
        ? [
            {
              key: "other",
              label: otherLabel,
              count: naturalOtherCount,
              pct: roundPct(naturalOtherCount, total),
            },
          ]
        : []),
    ];
  }

  const head = ranked.slice(0, maxRows - 1);
  const tailCount =
    ranked.slice(maxRows - 1).reduce((sum, row) => sum + row.count, 0) +
    naturalOtherCount;
  return [
    ...head.map((row) => ({ ...row, pct: roundPct(row.count, total) })),
    {
      key: "other",
      label: otherLabel,
      count: tailCount,
      pct: roundPct(tailCount, total),
    },
  ];
}

function countBy(
  rows: VersionBreakdownRow[],
  pick: (row: VersionBreakdownRow) => { key: string; label: string },
): Map<string, { label: string; count: number }> {
  const counts = new Map<string, { label: string; count: number }>();
  for (const row of rows) {
    const { key, label } = pick(row);
    const weight = row.count ?? 1;
    const existing = counts.get(key);
    if (existing) {
      existing.count += weight;
    } else {
      counts.set(key, { label, count: weight });
    }
  }
  return counts;
}

function emptyBreakdown(): DeviceBreakdown {
  return {
    total: 0,
    devices: [],
    operatingSystems: [],
    browsers: [],
  };
}

export function aggregateDeviceBreakdown(
  rows: VersionBreakdownRow[],
  tr: MsgTr,
): DeviceBreakdown {
  const total = rows.reduce((sum, row) => sum + (row.count ?? 1), 0);
  if (total === 0) return emptyBreakdown();

  const deviceCounts = countBy(rows, (row) => normalizeDevice(row.device, tr));
  const devices = DEVICE_KEYS.flatMap((key): BreakdownSlice[] => {
    const count = deviceCounts.get(key)?.count ?? 0;
    if (count === 0) return [];
    return [
      {
        key,
        label: tr(DEVICE_CATALOG[key].label),
        count,
        pct: roundPct(count, total),
      },
    ];
  });

  const operatingSystems = toItems(
    countBy(rows, (row) => normalizeOs(row.os, tr)),
    total,
    tr,
  );

  const browsers = toItems(
    countBy(rows, (row) => normalizeBrowser(row.browser, tr)),
    total,
    tr,
  );

  return { total, devices, operatingSystems, browsers };
}
