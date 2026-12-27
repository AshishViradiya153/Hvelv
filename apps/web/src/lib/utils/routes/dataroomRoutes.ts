export function parseRoomIdFromPath(
  pathname: string | null | undefined,
): string | null {
  if (!pathname) return null;
  const match = pathname.match(/^\/organization\/[^/]+\/datarooms\/([^/]+)/);
  const id = match?.[1];
  if (!id || id === "current") return null;
  return id;
}

export function roomsUrl(organization?: { slug: string } | null): string {
  return organization
    ? `/organization/${organization.slug}/datarooms`
    : "/organizations";
}

export function roomsUrlBySlug(slug: string): string {
  return `/organization/${slug}/datarooms`;
}

export function roomUrl(
  organization: { slug: string } | null | undefined,
  dataroomId: string,
): string {
  return organization
    ? `/organization/${organization.slug}/datarooms/${dataroomId}`
    : "/organizations";
}

export function roomUrlBySlug(slug: string, dataroomId: string): string {
  return `/organization/${slug}/datarooms/${dataroomId}`;
}

export function deletedRootUrl(slug: string, dataroomId: string): string {
  return `/organization/${slug}/datarooms/${dataroomId}/deleted`;
}

export function isDeletedPathname(
  pathname: string | null | undefined,
): boolean {
  if (!pathname) return false;
  return /\/datarooms\/[^/]+\/deleted(?:\/|$)/.test(pathname);
}

export function downloadsRootUrl(slug: string, dataroomId: string): string {
  return `/organization/${slug}/datarooms/${dataroomId}/downloads`;
}

export function isDownloadsPathname(
  pathname: string | null | undefined,
): boolean {
  if (!pathname) return false;
  return /\/datarooms\/[^/]+\/downloads(?:\/|$)/.test(pathname);
}

export function roomPageUrl(
  slug: string,
  dataroomId: string,
  page: string,
  query?: Record<string, string | null | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value) params.set(key, value);
  }
  const q = params.toString();
  const base =
    page === "content"
      ? `/organization/${slug}/datarooms/${dataroomId}`
      : `/organization/${slug}/datarooms/${dataroomId}/${page}`;
  return q ? `${base}?${q}` : base;
}

export function roomFolderUrl(
  slug: string,
  dataroomId: string,
  folderId: string | null | undefined,
  options?: { deleted?: boolean | undefined },
): string {
  const base = options?.deleted
    ? `/organization/${slug}/datarooms/${dataroomId}/deleted`
    : `/organization/${slug}/datarooms/${dataroomId}`;
  if (!folderId) return base;
  return `${base}/folders/${encodeURIComponent(folderId)}`;
}

export function folderHrefWithParams(
  base: string,
  folderId: string | null | undefined,
  searchParams: { toString(): string },
): string {
  const root = base.replace(/\/folders\/[^/]+\/?$/, "");
  const params = new URLSearchParams(searchParams.toString());
  params.delete("activeFilter");
  // Stray params that never participate in folder navigation.
  params.delete("folderId");
  params.delete("id");
  const qs = params.toString();
  const path = folderId?.trim()
    ? `${root}/folders/${encodeURIComponent(folderId.trim())}`
    : root;
  return qs ? `${path}?${qs}` : path;
}

export function clientSearchSuffix(search: string): string {
  const params = new URLSearchParams(search);
  params.delete("activeFilter");
  params.delete("id");
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

/** Room scope lives in the path so a shared link cannot drop it. */
export function getDataroomDocDetailUrl(
  slug: string,
  dataroomId: string,
  documentId: string,
  options?: { tab?: string | null | undefined },
): string {
  const base = `/organization/${slug}/datarooms/${encodeURIComponent(
    dataroomId,
  )}/documents/${encodeURIComponent(documentId)}`;
  const tab = typeof options?.tab === "string" ? options.tab.trim() : "";
  return tab ? `${base}?tab=${encodeURIComponent(tab)}` : base;
}

/** Back target for a room-scoped document; null when the page is unscoped. */
export function documentBackUrl(
  organizationSlug: string,
  scopedDataroomId: string | undefined,
): string | null {
  return scopedDataroomId
    ? roomUrlBySlug(organizationSlug, scopedDataroomId)
    : null;
}

export function roomGroupUrl(
  slug: string,
  dataroomId: string,
  groupId: string,
): string {
  return `/organization/${slug}/datarooms/${dataroomId}/groups/${groupId}`;
}

function parseGroupIdFromPath(
  pathname: string | null | undefined,
): string | undefined {
  if (!pathname) return undefined;
  const match = pathname.match(/\/groups\/([^/]+)/);
  return match?.[1];
}

export function resolveGroupId(
  pathname: string | null | undefined,
  groupIdFromSearch?: string | null,
): string | undefined {
  // On a group detail path the segment is authoritative; the query param is
  // only a fallback for surfaces without a group segment.
  const fromPath = parseGroupIdFromPath(pathname);
  if (fromPath) return fromPath;
  return groupIdFromSearch?.trim() || undefined;
}

export function linksPermissionsUrl(slug: string, dataroomId: string): string {
  return `/organization/${slug}/datarooms/${dataroomId}/links-permissions`;
}

export function groupsListUrl(slug: string, dataroomId: string): string {
  return roomPageUrl(slug, dataroomId, "groups");
}

export type RoomSettingsTab = "general" | "members";

export function parseRoomSettingsTab(
  value: string | null | undefined,
): RoomSettingsTab {
  return value === "members" ? "members" : "general";
}

export function roomSettingsUrl(
  slug: string,
  dataroomId: string,
  tab: RoomSettingsTab,
): string {
  return `${roomPageUrl(slug, dataroomId, "settings")}?tab=${tab}`;
}
