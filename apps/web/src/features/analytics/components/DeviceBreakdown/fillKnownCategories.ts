import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import type {
  BreakdownSlice,
  DeviceBreakdown,
} from "@/features/analytics/schemas/deviceBreakdown";
import {
  BROWSER_CATALOG,
  catalogRows,
  DEVICE_CATALOG,
  OS_CATALOG,
  type BreakdownCatalogEntry,
} from "@/features/analytics/shared/deviceBreakdownCatalog";

const DEVICE_CATEGORIES = catalogRows(DEVICE_CATALOG);
const OS_CATEGORIES = catalogRows(OS_CATALOG);
const BROWSER_CATEGORIES = catalogRows(BROWSER_CATALOG);

function mergeOntoCatalog(
  sparse: BreakdownSlice[],
  catalog: { key: string; label: BreakdownCatalogEntry["label"] }[],
  tr: MsgTr,
): BreakdownSlice[] {
  const byKey = new Map(sparse.map((item) => [item.key, item]));
  const catalogKeys = new Set(catalog.map((c) => c.key));

  const filled = catalog.map((cat) => {
    const hit = byKey.get(cat.key);
    return hit ?? { key: cat.key, label: tr(cat.label), count: 0, pct: 0 };
  });

  const extras = sparse.filter(
    (item) => !catalogKeys.has(item.key) && item.key !== "other",
  );
  if (extras.length === 0) return filled;

  const otherIndex = filled.findIndex((row) => row.key === "other");
  if (otherIndex >= 0) {
    return [
      ...filled.slice(0, otherIndex),
      ...extras,
      ...filled.slice(otherIndex),
    ];
  }
  return [...filled, ...extras];
}

export function fillKnownCategories(
  raw: DeviceBreakdown,
  tr: MsgTr,
): DeviceBreakdown {
  return {
    total: raw.total,
    devices: mergeOntoCatalog(raw.devices, DEVICE_CATEGORIES, tr),
    operatingSystems: mergeOntoCatalog(raw.operatingSystems, OS_CATEGORIES, tr),
    browsers: mergeOntoCatalog(raw.browsers, BROWSER_CATEGORIES, tr),
  };
}
