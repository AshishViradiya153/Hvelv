import type { ContentFilter } from "@/lib/constants";

function orgDocsBasePath(slug: string, activeFilter: ContentFilter): string {
  if (activeFilter === "deleted") {
    return `/organization/${slug}/deleted`;
  }
  return `/organization/${slug}`;
}

export function getOrgDocsRootUrl(
  slug: string,
  activeFilter: ContentFilter,
  options?: { tagIds?: readonly unknown[] | null | undefined },
): string {
  const base = orgDocsBasePath(slug, activeFilter);
  const tagIds = (options?.tagIds ?? []).flatMap((id) => {
    const t = typeof id === "string" ? id.trim() : "";
    return t ? [t] : [];
  });
  if (tagIds.length === 0) return base;
  const params = new URLSearchParams();
  // Repeated keys match the client parser (nuqs array); the server reads both
  // repeated keys and csv, so one tag per param keeps the URL round-trippable.
  for (const tagId of tagIds) params.append("tagId", tagId);
  return `${base}?${params.toString()}`;
}

export function getOrgDownloadsUrl(slug: string): string {
  return `/organization/${slug}/downloads`;
}

export function isOrgDownloadsPathname(
  pathname: string | null | undefined,
): boolean {
  if (!pathname) return false;
  return /\/organization\/[^/]+\/(?:personal\/)?downloads(?:\/|$)/.test(
    pathname,
  );
}

/** Private per-member document space. */
export function getPersonalDocsRootUrl(slug: string): string {
  return `/organization/${slug}/personal`;
}

export function getPersonalTrashUrl(slug: string): string {
  return `/organization/${slug}/personal/trash`;
}

export function getPersonalDownloadsUrl(slug: string): string {
  return `/organization/${slug}/personal/downloads`;
}

export function getPersonalFolderUrl(
  slug: string,
  folderId: string | null | undefined,
  options?: { inTrash?: boolean | undefined },
): string {
  const base = options?.inTrash
    ? getPersonalTrashUrl(slug)
    : getPersonalDocsRootUrl(slug);
  if (!folderId) return base;
  return `${base}/folders/${encodeURIComponent(folderId)}`;
}

export function isPersonalDownloadsPathname(
  pathname: string | null | undefined,
): boolean {
  if (!pathname) return false;
  return /\/organization\/[^/]+\/personal\/downloads(?:\/|$)/.test(pathname);
}

export function isPersonalTrashPathname(
  pathname: string | null | undefined,
): boolean {
  if (!pathname) return false;
  return /\/organization\/[^/]+\/personal\/trash(?:\/|$)/.test(pathname);
}

/** The open folder is a node id in the path; null opens the scope root. */
export function getOrganizationFolderUrl(
  slug: string,
  activeFilter: ContentFilter,
  folderId: string | null | undefined,
): string {
  const base = orgDocsBasePath(slug, activeFilter);
  if (!folderId) return base;
  return `${base}/folders/${encodeURIComponent(folderId)}`;
}

export function getOrgDocDetailUrl(
  slug: string,
  documentId: string,
  options?: {
    tab?: string | null | undefined;
    dataroomId?: string | null | undefined;
    query?: Record<string, string | null | undefined> | undefined;
  },
): string {
  const params = new URLSearchParams();
  const tab = typeof options?.tab === "string" ? options.tab.trim() : "";
  if (tab) params.set("tab", tab);
  const dataroomId =
    typeof options?.dataroomId === "string" ? options.dataroomId.trim() : "";
  if (dataroomId) params.set("dataroomId", dataroomId);
  for (const [key, value] of Object.entries(options?.query ?? {})) {
    if (value) params.set(key, value);
  }
  const q = params.toString();
  const base = `/organization/${slug}/${documentId}`;
  return q ? `${base}?${q}` : base;
}
