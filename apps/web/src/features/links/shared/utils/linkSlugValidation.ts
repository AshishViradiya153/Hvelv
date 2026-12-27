import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import { isUuid } from "@/lib/utils/isUuid";

const RESERVED_LINK_SLUGS = [
  "api",
  "_next",
  "_static",
  "admin",
  "app",
  "www",
  "mail",
  "ftp",
  "blog",
  "help",
  "support",
  "docs",
  "status",
  "dashboard",
  "login",
  "signup",
  "auth",
  "oauth",
  "billing",
  "pricing",
  "about",
  "contact",
  "privacy",
  "terms",
  "legal",
  "security",
  "careers",
  "jobs",
  "press",
  "news",
  "media",
  "investors",
  "partners",
  "developers",
  "integrations",
  "marketplace",
  "community",
  "forum",
  "chat",
  "feedback",
  "bug",
  "feature",
  "roadmap",
  "view",
  "viewer",
  "viewers",
  "dataroom",
  "datarooms",
  "data-room",
  "data-rooms",
  "organization",
  "organizations",
  "settings",
  "links",
  "documents",
  "folders",
  "groups",
  "tags",
  "analytics",
  "audit",
  "audit-log",
  "audit-logs",
  "tasks",
  "favicon.ico",
  "favicon-16x16.png",
  "favicon-32x32.png",
  "apple-touch-icon.png",
  "brand-64x64.png",
  "android-chrome-192x192.png",
  "android-chrome-512x512.png",
  "web-app-manifest-192x192.png",
  "web-app-manifest-512x512.png",
  "sitemap.xml",
  "robots.txt",
  "manifest.webmanifest",
  "manifest.json",
  "site.webmanifest",
  "apple-app-site-association",
  ".well-known",
] as const;

const RESERVED_LINK_SLUG_SET = new Set<string>(RESERVED_LINK_SLUGS);

const RESERVED_KEY_GLOBAL_SET = new Set([
  "favicon.ico",
  "sitemap.xml",
  "robots.txt",
  "manifest.webmanifest",
  "manifest.json",
  "apple-app-site-association",
]);

const VALID_SLUG_REGEX = new RegExp(
  /^[0-9A-Za-z_\u0080-\uFFFF/\-\p{Emoji}.]+$/u,
);

function isUnsupportedSlug(slug: string): boolean {
  return (
    slug.startsWith(".well-known") ||
    slug.endsWith(".php") ||
    slug.endsWith(".php7")
  );
}

export function isReservedKeyGlobal(slug: string): boolean {
  return RESERVED_KEY_GLOBAL_SET.has(slug);
}

export function isReservedLinkSlug(slug: string): boolean {
  return RESERVED_LINK_SLUG_SET.has(slug.toLowerCase());
}

const MAX_SLUG_LENGTH = 100;

export function processSlug(slug: string): string | null {
  // Canonical NFC+lowercase (matches probe + UI sanitizer); "_root"
  // rejected like every underscore-prefixed slug (no sentinels).
  const canonical = slug.normalize("NFC").toLowerCase();
  if (canonical.length > MAX_SLUG_LENGTH) return null;
  if (!VALID_SLUG_REGEX.test(canonical)) return null;
  // Lone surrogates and C1 controls pass the broad character class above
  // but are not valid input for Postgres text columns (invalid UTF-8 would
  // surface as a 500 at insert). Reject them as malformed slugs instead.
  if (/[\u007F-\u009F\uD800-\uDFFF]/u.test(canonical)) return null;
  if (canonical.startsWith("_")) return null;
  if (isUnsupportedSlug(canonical)) return null;
  const processed = canonical.replace(/^\/+|\/+$/g, "");
  if (
    !processed ||
    processed === "." ||
    processed === ".." ||
    processed.includes("/") ||
    // A UUID-shaped key is always resolved as a link id, so it would be an
    // unreachable custom slug.
    isUuid(processed)
  ) {
    return null;
  }
  return processed;
}

export function validateLinkSlug(slug: string): MessageDescriptor | null {
  if (!slug || slug.trim().length === 0) {
    return null;
  }

  if (slug.trim().length > MAX_SLUG_LENGTH) {
    return msg`Slug must be ${MAX_SLUG_LENGTH} characters or fewer`;
  }
  const processed = processSlug(slug.trim());
  if (processed === null) {
    return msg`Invalid slug format`;
  }
  if (isReservedKeyGlobal(processed)) {
    return msg`${processed} is a reserved path and cannot be used as a short link.`;
  }
  if (isReservedLinkSlug(processed)) {
    return msg`${processed} is a reserved slug and cannot be used`;
  }
  return null;
}
