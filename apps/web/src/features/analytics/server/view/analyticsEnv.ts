import "server-only";

import { userAgent } from "next/server";

import { getDomainWithoutWWW } from "@hvelv/shared/lib/domain";

import { capitalize } from "@/lib/utils";
import { resolveRequestGeo } from "@/lib/utils/geo";

/** Strip query/hash: Referer URLs can carry emails or reset tokens. */
function sanitizedRefererUrl(referer: string | null): string {
  if (!referer) return "(direct)";
  try {
    const url = new URL(referer);
    return `${url.origin}${url.pathname}`;
  } catch {
    return "(direct)";
  }
}

/** Geo/UA/referrer of the current request, shaped for the Tinybird columns. */
export function buildAnalyticsEnv(headersList: Headers) {
  const ua = userAgent({ headers: headersList });
  const finalGeo = resolveRequestGeo(headersList);
  const referer = headersList.get("referer");

  return {
    continent: finalGeo.continent || "",
    country: finalGeo.country || "Unknown",
    city: finalGeo.city || "Unknown",
    region: finalGeo.region || "Unknown",
    latitude: finalGeo.latitude || "Unknown",
    longitude: finalGeo.longitude || "Unknown",
    vercelRegion: finalGeo.vercel_region || "",
    // Raw IP and the full UA string are personal data. Analytics keeps the
    // derived device/geo fields only; audit logs retain them for security.
    ua: "Unknown",
    browser: ua.browser.name || "Unknown",
    browserVersion: ua.browser.version || "Unknown",
    engine: ua.engine.name || "Unknown",
    engineVersion: ua.engine.version || "Unknown",
    os: ua.os.name || "Unknown",
    osVersion: ua.os.version || "Unknown",
    device: (ua.device.type && capitalize(ua.device.type)) || "Desktop",
    deviceVendor: ua.device.vendor || "Unknown",
    deviceModel: ua.device.model || "Unknown",
    cpuArchitecture: ua.cpu.architecture || "Unknown",
    bot: ua.isBot ? 1 : 0, // Tinybird column is an int
    referer: referer ? getDomainWithoutWWW(referer) || "(direct)" : "(direct)",
    refererUrl: sanitizedRefererUrl(referer),
    ipAddress: "",
  };
}
