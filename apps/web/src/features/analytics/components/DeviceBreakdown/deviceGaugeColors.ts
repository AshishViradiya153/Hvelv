import {
  catalogColors,
  DEVICE_CATALOG,
} from "@/features/analytics/shared/deviceBreakdownCatalog";

export const DEVICE_GAUGE_COLORS: Record<string, string> =
  catalogColors(DEVICE_CATALOG);
