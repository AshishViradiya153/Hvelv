import "server-only";

import { headers } from "next/headers";

import { resolveRequestGeo } from "@/lib/utils/geo";
import {
  DEFAULT_REGION,
  getSuggestedRegion,
  type RegionCode,
} from "@/lib/utils/regionMapping";

export async function getSuggestedStorageRegion(): Promise<RegionCode> {
  try {
    const geo = resolveRequestGeo(await headers());
    // Ignore "Unknown" so country/continent fallbacks still run
    return getSuggestedRegion(
      geo.country === "Unknown" ? null : geo.country,
      geo.continent === "Unknown" ? null : geo.continent,
    );
  } catch (error) {
    console.error("Error getting suggested region:", error);
    return DEFAULT_REGION;
  }
}
