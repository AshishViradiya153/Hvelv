import { z } from "zod";

import { boundedPage, MAX_PER_PAGE } from "@hvelv/shared/api/pagination";
import {
  clampListPage,
  clampListPerPage,
  parseTextFilterParam,
} from "@hvelv/shared/lib/listParams";

import {
  resolveDateFilterFromKeys,
  type CreatedAtBoundResolver,
  type CreatedAtFilterOptions,
} from "@/features/content";
import {
  organizationMemberRecordSchema,
  type OrganizationMemberRecord,
} from "@/features/organization/shared/members/memberUtils.ts";
import { MAX_FILTER_IDS } from "@/lib/constants/filterLimits";

export const MEMBERS_PAGE_KEY = "membersPage";
export const MEMBERS_PER_PAGE_KEY = "membersPerPage";
export const MEMBERS_SORT_KEY = "membersSort";

export const MEMBERS_USER_FILTER_KEY = "user";
export const MEMBERS_ROLE_FILTER_KEY = "role";
export const MEMBERS_JOINED_FROM_KEY = "membersJoinedFrom";
export const MEMBERS_JOINED_TO_KEY = "membersJoinedTo";

export const MEMBERS_DEFAULT_PER_PAGE = 10;

/** Default members sort; the client omits `sort` when it matches (SSR seed parity). */
export const MEMBERS_DEFAULT_SORT = [{ id: "user", desc: false }];
const MEMBERS_MAX_PER_PAGE = MAX_PER_PAGE;

type OrganizationMember = OrganizationMemberRecord;

export interface OrgMembersListOptions {
  page?: number | undefined;
  perPage?: number | undefined;
  sort?: string | undefined;
  user?: string | undefined;
  roles?: string[] | undefined;
  joinedAt?: CreatedAtFilterOptions | undefined;
}

export interface OrgMembers {
  members: OrganizationMember[];
  total: number;
  pageCount: number;
  servedPage: number;
}

export const orgMembersSchema = z.looseObject({
  members: z.array(organizationMemberRecordSchema),
  total: z.number(),
  pageCount: z.number(),
  servedPage: z.number(),
});

function clampMembersPage(page: number | undefined): number {
  return clampListPage(page);
}

export function clampMembersPerPage(perPage: number | undefined): number {
  return clampListPerPage(perPage, {
    defaultPerPage: MEMBERS_DEFAULT_PER_PAGE,
    maxPerPage: MEMBERS_MAX_PER_PAGE,
  });
}

export function parseOrgMembers(
  searchParams: URLSearchParams,
  boundResolver?: CreatedAtBoundResolver,
): Required<Pick<OrgMembersListOptions, "page" | "perPage">> &
  Omit<OrgMembersListOptions, "page" | "perPage"> {
  const perPage = clampMembersPerPage(
    parseInt(
      searchParams.get("perPage") ?? String(MEMBERS_DEFAULT_PER_PAGE),
      10,
    ),
  );
  const page = boundedPage(
    clampMembersPage(parseInt(searchParams.get("page") ?? "1", 10)),
    perPage,
  ).page;
  const sort = searchParams.get("sort")?.trim() || undefined;
  const user = parseTextFilterParam(searchParams, MEMBERS_USER_FILTER_KEY);
  const roleValues = searchParams
    .getAll(MEMBERS_ROLE_FILTER_KEY)
    .map((value) => value.trim())
    .filter(Boolean)
    .slice(0, MAX_FILTER_IDS);
  const joinedAt = resolveDateFilterFromKeys(
    searchParams,
    {
      from: MEMBERS_JOINED_FROM_KEY,
      to: MEMBERS_JOINED_TO_KEY,
    },
    boundResolver,
  );

  return {
    page,
    perPage,
    sort,
    user,
    roles: roleValues.length ? roleValues : undefined,
    joinedAt,
  };
}
