import { geolocation, ipAddress } from "@vercel/functions";

import { EEA_UK_CH_COUNTRIES } from "@/lib/constants/countries";
import { isVercel } from "@/lib/env/envAccessors";

/** `countryRegion` is ISO 3166-2, `region` is Vercel edge; continent comes from `x-vercel-ip-continent`. */
export interface CompleteGeo {
  continent: string;
  country: string;
  city: string;
  region: string;
  latitude: string;
  longitude: string;
  vercel_region: string;
  ip?: string | undefined;
}

const LOCALHOST_IP = "127.0.0.1";

const LOCALHOST_GEO_DATA: CompleteGeo = {
  continent: "NA",
  city: "San Francisco",
  region: "CA",
  country: "US",
  latitude: "37.7749",
  longitude: "-122.4194",
  vercel_region: "sfo1",
  ip: LOCALHOST_IP,
};

const UNKNOWN_GEO_DATA: CompleteGeo = {
  continent: "Unknown",
  country: "Unknown",
  city: "Unknown",
  region: "Unknown",
  latitude: "Unknown",
  longitude: "Unknown",
  vercel_region: "",
};

export function resolveRequestGeo(headers: Headers): CompleteGeo {
  if (!isVercel()) {
    if (process.env.NODE_ENV === "development") {
      return { ...LOCALHOST_GEO_DATA };
    }
    return { ...UNKNOWN_GEO_DATA };
  }

  const geo = geolocation({ headers });
  const ip = ipAddress({ headers });

  return {
    // Not exposed by geolocation(); set by Vercel Proxy (AF/AN/AS/EU/NA/OC/SA)
    continent: headers.get("x-vercel-ip-continent") || "Unknown",
    country: geo.country || "Unknown",
    city: geo.city || "Unknown",
    region: geo.countryRegion || "Unknown",
    latitude: geo.latitude || "Unknown",
    longitude: geo.longitude || "Unknown",
    vercel_region: geo.region || "",
    ip: typeof ip === "string" && ip.trim().length > 0 ? ip : undefined,
  };
}

const RESTRICTED_COUNTRIES = [
  ...EEA_UK_CH_COUNTRIES,
  // EU/EEA territories reported under their own alpha-2 codes
  "AX", // Åland
  "IC", // Canary Islands
  "GF", // French Guiana
  "GP", // Guadeloupe
  "MQ", // Martinique
  "RE", // Réunion
  "YT", // Mayotte
  "PM", // Saint-Pierre-et-Miquelon
  "MF", // Saint-Martin
  "BL", // Saint-Barthélemy
  // UK crown dependencies + Gibraltar
  "GG",
  "JE",
  "IM",
  "GI",
  // EU adequacy decisions outside the EEA/UK
  "AD", // Andorra
  "SM", // San Marino
  "MC", // Monaco
] as const;

export function isPrivacyRestricted(
  countryCode: string | undefined | null,
): boolean {
  if (!countryCode || countryCode === "Unknown") return true;
  if (!/^[A-Za-z]{2}$/.test(countryCode)) return true;
  return RESTRICTED_COUNTRIES.includes(
    countryCode.toUpperCase() as (typeof RESTRICTED_COUNTRIES)[number],
  );
}
