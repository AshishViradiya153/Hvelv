export function settingsUrl(organization?: { slug: string } | null): string {
  return organization
    ? `/organization/${organization.slug}/settings`
    : "/organizations";
}

export function settingsUrlBySlug(slug: string): string {
  return `/organization/${slug}/settings`;
}

export const NEW_FILES_PAGE = "dataroom-new-files" as const;

export function newFilesUrl(slug: string): string {
  return orgSettingsUrl(slug, NEW_FILES_PAGE);
}

export function newFilesUrlFor(
  organization: { slug: string } | null | undefined,
): string {
  return settingsPageUrl(organization, NEW_FILES_PAGE);
}

export function settingsPageUrl(
  organization: { slug: string } | null | undefined,
  page: string,
): string {
  return organization
    ? `/organization/${organization.slug}/settings/${page}`
    : "/organizations";
}

export function orgSettingsUrl(slug: string, page: string): string {
  return `/organization/${slug}/settings/${page}`;
}

export function settingsTabUrl(
  slug: string,
  page: string,
  tab: string,
): string {
  return `/organization/${slug}/settings/${page}?tab=${tab}`;
}

export function settingsEditUrl(
  slug: string,
  page: string,
  id: string,
): string {
  return `/organization/${slug}/settings/${page}/${id}/edit`;
}

export function settingsNewUrl(slug: string, page: string): string {
  return `/organization/${slug}/settings/${page}/new`;
}

export const DEV_WH_PAGE = "developers/webhooks" as const;
export function devWhUrl(slug: string): string {
  return orgSettingsUrl(slug, DEV_WH_PAGE);
}

export function devWhNewUrl(slug: string): string {
  return settingsNewUrl(slug, DEV_WH_PAGE);
}

export function devWhEditUrl(slug: string, webhookId: string): string {
  return settingsEditUrl(slug, DEV_WH_PAGE, webhookId);
}

export function devKeysUrl(slug: string): string {
  return orgSettingsUrl(slug, "developers/api-keys");
}
