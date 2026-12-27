import {
  BROWSER_CATALOG,
  catalogColors,
  OS_CATALOG,
} from "@/features/analytics/shared/deviceBreakdownCatalog";

export const OS_GAUGE_COLORS: Record<string, string> =
  catalogColors(OS_CATALOG);

export const BROWSER_GAUGE_COLORS: Record<string, string> =
  catalogColors(BROWSER_CATALOG);
