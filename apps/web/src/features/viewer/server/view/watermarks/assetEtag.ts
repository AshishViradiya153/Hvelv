import "server-only";

import { contentEtag } from "@/lib/storage/httpEtag";

/** Bump when the renderer changes output bytes, or clients keep a stale 304. */
const WATERMARK_ETAG_VERSION = 2;

const PLACEHOLDER_TO_STAMP: Record<string, string> = {
  email: "email",
  date: "date",
  time: "time",
  link: "link",
  company: "company",
  device: "device",
  expiry: "expiry",
  sessionid: "sessionId",
  geo: "geo",
  ip: "ipAddress",
  ipaddress: "ipAddress",
};
const PLACEHOLDER_RE = /{{\s*([a-zA-Z]+)\s*}}/gi;

function referencedStampFields(text: string | null | undefined): string[] {
  if (!text) return [];
  const keys = new Set<string>();
  for (const match of text.matchAll(PLACEHOLDER_RE)) {
    const key = match[1];
    const mapped = key ? PLACEHOLDER_TO_STAMP[key.toLowerCase()] : undefined;
    if (mapped) keys.add(mapped);
  }
  return [...keys];
}

export function watermarkedAssetEtag(input: {
  sourcePath: string;
  watermarkConfig: unknown;
  viewerStamp: object;
}): string {
  const text =
    input.watermarkConfig && typeof input.watermarkConfig === "object"
      ? (input.watermarkConfig as { text?: string | null | undefined }).text
      : undefined;
  const stamp: Record<string, unknown> = {};
  const stampSource = input.viewerStamp as Record<string, unknown>;
  for (const key of referencedStampFields(text)) {
    stamp[key] = stampSource[key];
  }
  return contentEtag(
    WATERMARK_ETAG_VERSION,
    input.sourcePath,
    input.watermarkConfig,
    stamp,
  );
}
