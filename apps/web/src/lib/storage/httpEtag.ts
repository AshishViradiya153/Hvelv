import "server-only";

import { createHash } from "node:crypto";

import { stableStringify } from "@/lib/utils/stableStringify";

/** Matches the digest width used by the `/api/image` content-addressed cache. */
const ETAG_DIGEST_LENGTH = 27;

/** Derived up front so a route can answer `304` before paying for the body. */
export function contentEtag(...parts: unknown[]): string {
  const digest = createHash("sha1")
    .update(parts.map(stableStringify).join("\u0000"))
    .digest("base64url")
    .slice(0, ETAG_DIGEST_LENGTH);

  return `"${digest}"`;
}

/** Strip the weak prefix (`W/"..."` -> `"..."`). */
function stripWeak(tag: string): string {
  const trimmed = tag.trim();
  return trimmed.startsWith("W/") ? trimmed.slice(2) : trimmed;
}

/** RFC 9110 §13.1.2 uses weak comparison even for strong ETags. */
export function ifNoneMatchSatisfied(
  header: string | null | undefined,
  etag: string,
): boolean {
  if (!header) return false;

  const target = stripWeak(etag);

  return header.split(",").some((raw) => {
    const tag = raw.trim();
    if (!tag) return false;
    if (tag === "*") return true;
    return stripWeak(tag) === target;
  });
}

/** S3 returns ETags already quoted; normalize defensively. */
export function quotedEtag(etag: string | null | undefined): string | null {
  const trimmed = etag?.trim();
  if (!trimmed) return null;
  return trimmed.startsWith('"') ? trimmed : `"${trimmed}"`;
}
