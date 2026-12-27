const ORG_PATH_RE = /^\/organization\/([^/]+)/;

export const ORGS_QUERY_KEY = "/api/organizations";

export const GLOBAL_API_PREFIXES = [
  ORGS_QUERY_KEY,
  "/api/invitations/incoming",
] as const;

function matchesApiPrefix(key: string, prefix: string): boolean {
  if (!key.startsWith(prefix)) return false;
  if (key.length === prefix.length) return true;
  const next = key[prefix.length];
  return next === "?" || next === "/";
}

function isGlobalApiPath(path: string): boolean {
  return GLOBAL_API_PREFIXES.some((globalApiPrefix) =>
    matchesApiPrefix(path, globalApiPrefix),
  );
}

export type OrgApiLocator = {
  slug?: string | null | undefined;
  organizationId?: string | null | undefined;
};

export function orgScopedApiUrl(
  url: string,
  locator: string | OrgApiLocator,
): string {
  if (!url.startsWith("/api/")) return url;

  const path = url.split("?")[0] ?? url;
  if (isGlobalApiPath(path)) return url;

  const query = url.includes("?") ? url.slice(url.indexOf("?") + 1) : "";
  const params = new URLSearchParams(query);

  const loc = typeof locator === "string" ? { slug: locator } : locator;
  const organizationId = loc.organizationId?.trim();
  const slug = loc.slug?.trim();

  if (organizationId && !params.has("organizationId")) {
    params.set("organizationId", organizationId);
  }
  if (slug && !params.has("slug")) {
    params.set("slug", slug);
  }

  if (!params.has("organizationId") && !params.has("slug")) {
    return url;
  }

  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

export function orgDataKey(
  url: string | null | undefined,
  organizationSlug: string | null | undefined,
  organizationId?: string | null,
): string | null {
  if (!url) return null;
  const id = organizationId?.trim();
  const slug = organizationSlug?.trim();
  if (!id && !slug) return null;
  return orgScopedApiUrl(url, { organizationId: id, slug });
}

export function orgQueryKey(slug: string, invite?: boolean): string {
  return `/api/organization?slug=${encodeURIComponent(slug)}${invite ? "&invite=1" : ""}`;
}

function slugFromPath(pathname: string): string | null {
  const match = pathname.match(ORG_PATH_RE);
  const slug = match?.[1] ?? null;
  if (!slug || slug === "current") return null;
  return slug;
}

export function withSlug(url: string): string {
  if (typeof window === "undefined") return url;
  const pageSlug = slugFromPath(window.location.pathname);
  if (!pageSlug) return url;
  return orgScopedApiUrl(url, pageSlug);
}
