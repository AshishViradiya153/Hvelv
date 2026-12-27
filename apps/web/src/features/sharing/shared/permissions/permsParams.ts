import { boundedPage, boundedPageCount } from "@hvelv/shared/api/pagination";

export const PERMS_LINKS_PAGE = "permLinksPage";
export const PERMS_LINKS_PER_PAGE = "permLinksPerPage";
export const PERMS_GROUPS_PAGE = "permGroupsPage";
export const PERMS_GROUPS_PER_PAGE = "permGroupsPerPage";

export const PERMS_PAGE_DEFAULT = 10;
const PERMS_PAGE_MAX = 50;

export type PermsPage = {
  page: number;
  perPage: number;
  total: number;
  pageCount: number;
};

export type PermsPageIn = {
  linksPage: number;
  linksPerPage: number;
  groupsPage: number;
  groupsPerPage: number;
};

export function clampPermsPage(
  page: number,
  perPage: number,
): { page: number; perPage: number; skip: number } {
  const safePerPage = Number.isFinite(perPage)
    ? Math.min(PERMS_PAGE_MAX, Math.max(1, Math.floor(perPage)))
    : PERMS_PAGE_DEFAULT;
  // The shared bound owns the page ceiling (offset wall); a hand-rolled
  // page number here previously allowed OFFSET ~10^11.
  const window = boundedPage(page, safePerPage);

  return {
    page: window.page,
    perPage: window.perPage,
    skip: window.offset,
  };
}

export function permsPageCount(total: number, perPage: number): number {
  if (total <= 0) return 0;
  return boundedPageCount(Math.ceil(total / perPage), perPage);
}

function readSearchParamInt(
  searchParams: URLSearchParams,
  key: string,
  fallback: number,
): number {
  const raw = searchParams.get(key);
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function parsePermsPage(searchParams: URLSearchParams): PermsPageIn {
  const links = clampPermsPage(
    readSearchParamInt(searchParams, PERMS_LINKS_PAGE, 1),
    readSearchParamInt(searchParams, PERMS_LINKS_PER_PAGE, PERMS_PAGE_DEFAULT),
  );
  const groups = clampPermsPage(
    readSearchParamInt(searchParams, PERMS_GROUPS_PAGE, 1),
    readSearchParamInt(searchParams, PERMS_GROUPS_PER_PAGE, PERMS_PAGE_DEFAULT),
  );

  return {
    linksPage: links.page,
    linksPerPage: links.perPage,
    groupsPage: groups.page,
    groupsPerPage: groups.perPage,
  };
}

export function buildPermsApiParams(
  options: {
    dataroomId?: string | null | undefined;
  } & PermsPageIn,
): URLSearchParams {
  const params = new URLSearchParams();
  const dataroomId = options.dataroomId?.trim();
  if (dataroomId) {
    params.set("dataroomId", dataroomId);
  }
  params.set(PERMS_LINKS_PAGE, String(options.linksPage));
  params.set(PERMS_LINKS_PER_PAGE, String(options.linksPerPage));
  params.set(PERMS_GROUPS_PAGE, String(options.groupsPage));
  params.set(PERMS_GROUPS_PER_PAGE, String(options.groupsPerPage));
  return params;
}
