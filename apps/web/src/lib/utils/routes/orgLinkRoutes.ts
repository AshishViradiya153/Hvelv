export type LinkDetailTab = "overview" | "analytics" | "invitations";

export function getOrgLinksUrl(slug: string): string {
  return `/organization/${slug}/links`;
}

export function getOrgLinkDetailUrl(
  slug: string,
  linkId: string,
  options?: {
    tab?: string | null | undefined;
    query?: Record<string, string | null | undefined> | undefined;
  },
): string {
  const params = new URLSearchParams();
  const tab = options?.tab?.trim();
  if (tab) params.set("tab", tab);
  for (const [key, value] of Object.entries(options?.query ?? {})) {
    if (value) params.set(key, value);
  }
  const q = params.toString();
  const base = `/organization/${slug}/links/${linkId}`;
  return q ? `${base}?${q}` : base;
}

export function resolveLinkDetailTab(tab: string | null): LinkDetailTab {
  if (tab === "analytics" || tab === "invitations") return tab;
  return "overview";
}
