import { HVELV_BOOKING_URL } from "@hvelv/shared/lib/brand";

export const FOUNDER_CALL_URL = HVELV_BOOKING_URL;
export const SUPPORT_EMAIL = "support@hvelv.io";
export const REPORT_EMAIL = "report@hvelv.io";
export const HVELV_WEBSITE_URL =
  process.env["NEXT_PUBLIC_LANDING_URL"]?.["replace"](/\/$/, "") ??
  "https://www.hvelv.io";
export const HVELV_GITHUB_URL = "https://github.com/ridhamHvelv/hvelv";
export const HVELV_MAPS_URL =
  "https://www.google.com/maps/search/?api=1&query=8+The+Green+Suite+A+Dover+DE+19901+USA";
export const HVELV_ADDRESS_LINES = [
  "Hvelv, inc.",
  "8 The Green, Ste A",
  "Dover, DE 19901",
  "United States",
] as const;

export function viewerLabel(
  viewerName: string | null | undefined,
  viewerEmail: string | null | undefined,
  someoneLabel: string,
): string {
  if (viewerName) {
    return viewerEmail ? `${viewerName} (${viewerEmail})` : viewerName;
  }
  return viewerEmail ?? someoneLabel;
}
