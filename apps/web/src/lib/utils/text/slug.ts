import slugify from "slugify";

const RESERVED_SLUGS = new Set([
  "about",
  "admin",
  "api",
  "app",
  "auth",
  "billing",
  "blog",
  "bug",
  "careers",
  "chat",
  "community",
  "contact",
  "current",
  "dashboard",
  "data-room",
  "data-rooms",
  "dataroom",
  "datarooms",
  "developers",
  "docs",
  "feature",
  "feedback",
  "forum",
  "ftp",
  "help",
  "hvelv",
  "integrations",
  "investors",
  "jobs",
  "legal",
  "login",
  "mail",
  "media",
  "news",
  "oauth",
  "partners",
  "press",
  "pricing",
  "privacy",
  "roadmap",
  "security",
  "signup",
  "status",
  "support",
  "terms",
  "view",
  "viewer",
  "viewers",
  "welcome",
  "www",
]);

/** Slugify a filename fragment for storage keys/download names: bounded
 * length, never empty (emoji-only names slugify to ""). */
export function safeSlugPart(
  value: string,
  options: { maxLength: number; fallback: string },
): string {
  return slugify(value).slice(0, options.maxLength) || options.fallback;
}

export const generateSlug = (name: string): string => {
  const slug = slugify(name, {
    lower: true,
    strict: true,
    trim: true,
  });
  return slug || "";
};

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug.toLowerCase());
}
