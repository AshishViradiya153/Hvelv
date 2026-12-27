import "server-only";

import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";

import { getOrgProfileForViewer } from "@/features/content/server";
import { requestClientIp } from "@/features/viewer/server/session/resolveSession";
import { normalizeTimeZone } from "@/lib/localization/tz";
import { resolveRequestGeo } from "@/lib/utils/geo";
import {
  createWatermarkData,
  formatWatermarkDateTime,
} from "@/lib/utils/watermark/watermarkUtils";

const PLACEHOLDER_RE = /{{\s*([a-zA-Z]+)\s*}}/gi;

function hasPlaceholder(watermarkText: string, ...names: string[]): boolean {
  const found = new Set<string>();
  for (const match of watermarkText.matchAll(PLACEHOLDER_RE)) {
    if (match[1]) found.add(match[1].toLowerCase());
  }
  return names.some((name) => found.has(name));
}

function watermarkIp(
  request: NextRequest,
  watermarkText: string,
): string | undefined {
  const needsIp = hasPlaceholder(watermarkText, "ipaddress", "ip");
  if (!needsIp) return undefined;

  return requestClientIp(request.headers);
}

function watermarkDevice(request: NextRequest, watermarkText: string) {
  if (!hasPlaceholder(watermarkText, "device")) return undefined;

  const ua = request.headers.get("user-agent");
  if (!ua) return "Unknown device";
  if (/iPhone|iPad|iPod/i.test(ua)) return "Apple iOS";
  if (/Android/i.test(ua)) return "Android";
  if (/Windows/i.test(ua)) return "Windows";
  if (/Mac OS X|Macintosh/i.test(ua)) return "macOS";
  if (/Linux/i.test(ua)) return "Linux";
  if (/CrOS/i.test(ua)) return "ChromeOS";
  return "Unknown device";
}

function watermarkSessionId(
  linkId: string,
  watermarkText: string,
  email?: string,
  ip?: string,
  sessionId?: string,
): string | undefined {
  if (!hasPlaceholder(watermarkText, "sessionid")) return undefined;
  const input = sessionId
    ? `session:${linkId}:${sessionId}`
    : `${linkId}:${email ?? "anon"}:${ip ?? "?"}`;
  return createHash("sha256")
    .update(input)
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();
}

/** Human-readable geo string for the `{{geo}}` placeholder. */
function watermarkGeo(request: NextRequest, watermarkText: string) {
  if (!hasPlaceholder(watermarkText, "geo")) return undefined;

  const geo = resolveRequestGeo(request.headers);
  if (geo.country === "Unknown") return undefined;

  const parts = [geo.city, geo.region, geo.country].filter(
    (part) => part && part !== "Unknown",
  );
  return parts.length > 0 ? parts.join(", ") : geo.country;
}

/** Viewer zone: option > header > cookie > ?tz=; invalid ignored (UTC). */
function viewerTimeZone(
  request: NextRequest,
  explicit?: string,
): string | undefined {
  const candidates = [
    explicit,
    request.headers.get("x-viewer-timezone") ?? undefined,
    request.cookies.get("hvelv-viewer-tz")?.value,
    request.nextUrl.searchParams.get("tz") ?? undefined,
  ];
  for (const candidate of candidates) {
    const normalized = normalizeTimeZone(candidate);
    if (normalized) return normalized;
  }
  return undefined;
}

function formatExpiry(value?: Date | string | null, timeZone?: string): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return formatWatermarkDateTime(date, timeZone).date;
}

export type WatermarkViewerOptions = {
  organizationId?: string | null | undefined;
  expiresAt?: Date | string | null | undefined;
  email?: string | null | undefined;
  timeZone?: string | undefined;
  sessionId?: string | undefined;
};

export async function buildWatermarkViewer(
  request: NextRequest,
  linkId: string,
  linkName: string | null,
  watermarkText: string,
  options: WatermarkViewerOptions = {},
): Promise<ReturnType<typeof createWatermarkData>> {
  // Proven email only: callers pass the authorized watermark identity.
  // Session/claimed emails must never stamp (forgeable attribution).
  const email = options.email?.trim() || undefined;
  const ip = watermarkIp(request, watermarkText);
  const device = watermarkDevice(request, watermarkText);
  const sessionId = watermarkSessionId(
    linkId,
    watermarkText,
    email,
    ip,
    options.sessionId,
  );
  const geo = watermarkGeo(request, watermarkText);

  const company = hasPlaceholder(watermarkText, "company")
    ? options.organizationId
      ? ((await getOrgProfileForViewer(options.organizationId))?.name ?? "")
      : ""
    : undefined;

  const timeZone = viewerTimeZone(request, options.timeZone);

  const expiry = hasPlaceholder(watermarkText, "expiry")
    ? formatExpiry(options.expiresAt, timeZone)
    : undefined;

  return createWatermarkData({
    email,
    link: linkName,
    ipAddress: ip,
    device,
    sessionId,
    company,
    expiry,
    geo,
    timeZone,
  });
}
