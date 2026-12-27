import { MAX_PER_PAGE } from "@hvelv/shared/api/pagination";
import {
  clampListPage,
  clampListPerPage,
  multiSelectFilter,
  parseTextFilterParam,
} from "@hvelv/shared/lib/listParams";

import type { OrganizationMemberRecord } from "@/features/organization";

export const ACCESS_PAGE_KEY = "dataroomAccessPage";
export const ACCESS_PER_PAGE_KEY = "dataroomAccessPerPage";
export const ACCESS_SORT_KEY = "dataroomAccessSort";

export const ACCESS_USER_FILTER_KEY = "user";
export const ACCESS_ROLE_FILTER_KEY = "role";
export const ACCESS_FILTER_KEY = "access";

export const ACCESS_DEFAULT_PER_PAGE = 10;

/** Default sort shared with SSR: client omits `sort` when default, so must the seed. */
export const ACCESS_DEFAULT_SORT = [{ id: "user", desc: false }];
const ACCESS_MAX_PER_PAGE = MAX_PER_PAGE;

export type AccessMember = OrganizationMemberRecord & {
  hasAccess: boolean;
  excluded: boolean;
};

export interface AccessListOptions {
  page?: number | undefined;
  perPage?: number | undefined;
  sort?: string | undefined;
  user?: string | undefined;
  roles?: string[] | undefined;
  access?: string[] | undefined;
}

export interface AccessList {
  members: AccessMember[];
  total: number;
  pageCount: number;
  servedPage: number;
}

function clampAccessPage(page: number | undefined): number {
  return clampListPage(page);
}

export function clampAccessPerPage(perPage: number | undefined): number {
  return clampListPerPage(perPage, {
    defaultPerPage: ACCESS_DEFAULT_PER_PAGE,
    maxPerPage: ACCESS_MAX_PER_PAGE,
  });
}

export function parseAccessListParams(
  searchParams: URLSearchParams,
): Required<Pick<AccessListOptions, "page" | "perPage">> &
  Omit<AccessListOptions, "page" | "perPage"> {
  const page = clampAccessPage(parseInt(searchParams.get("page") ?? "1", 10));
  const perPage = clampAccessPerPage(
    parseInt(
      searchParams.get("perPage") ?? String(ACCESS_DEFAULT_PER_PAGE),
      10,
    ),
  );
  const sort = searchParams.get("sort")?.trim() || undefined;
  const user = parseTextFilterParam(searchParams, ACCESS_USER_FILTER_KEY);
  const roles = multiSelectFilter(searchParams, ACCESS_ROLE_FILTER_KEY);
  const access = multiSelectFilter(searchParams, ACCESS_FILTER_KEY);

  return { page, perPage, sort, user, roles, access };
}
