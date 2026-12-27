import "server-only";

import { isPrivacyRestricted, resolveRequestGeo } from "@/lib/utils/geo";

export function resolveAuditIpAddress(
  headersList: Headers,
  ip: string | undefined,
): string {
  if (!ip?.trim()) return "";
  const country = resolveRequestGeo(headersList).country;
  if (isPrivacyRestricted(country)) return "";
  return ip.trim();
}
