import { z } from "zod";

import {
  INVITATION_STATUS_VALUES,
  type InvitationStatus,
  type MemberRole,
} from "@hvelv/db/enums";
import { boundedPage, MAX_PER_PAGE } from "@hvelv/shared/api/pagination";
import {
  clampListPage,
  clampListPerPage,
  multiSelectEnum,
  parseTextFilterParam,
} from "@hvelv/shared/lib/listParams";

import { MEMBER_ROLES } from "@/features/organization/shared/members/memberUtils.ts";

export const PENDING_INVITES_PAGE_KEY = "pendingInvitationsPage";
export const PENDING_INVITATIONS_KEY = "pendingInvitationsPerPage";
export const PENDING_INVITES_SORT_KEY = "pendingInvitationsSort";

export const INVITES_PAGE_KEY = "incomingInvitationsPage";
export const INCOMING_INVITATIONS_KEY = "incomingInvitationsPerPage";
export const INVITES_SORT_KEY = "incomingInvitationsSort";

export const INVITE_EMAIL_KEY = "email";
export const INVITATIONS_ROLE_FILTER_KEY = "role";

export const INVITES_PER_PAGE = 10;
const INVITATIONS_MAX_PER_PAGE = MAX_PER_PAGE;

export interface OrgInviteRecord {
  id: string;
  email: string;
  role: MemberRole;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
  inviter: {
    user: {
      name: string | null;
      email: string;
    };
  };
  organization?:
    | {
        id: string;
        name: string;
        slug: string;
      }
    | undefined;
}

export interface InvitationsListOptions {
  page?: number | undefined;
  perPage?: number | undefined;
  sort?: string | undefined;
  email?: string | undefined;
  roles?: string[] | undefined;
}

export interface Invitations {
  invitations: OrgInviteRecord[];
  total: number;
  pageCount: number;
  servedPage: number;
}

export const orgInviteRecordSchema = z.looseObject({
  id: z.string(),
  email: z.string(),
  role: z.enum(MEMBER_ROLES),
  status: z.enum(INVITATION_STATUS_VALUES),
  expiresAt: z.string(),
  createdAt: z.string(),
  inviter: z.looseObject({
    user: z.looseObject({
      name: z.string().nullable(),
      email: z.string(),
    }),
  }),
  organization: z
    .looseObject({
      id: z.string(),
      name: z.string(),
      slug: z.string(),
    })
    .optional(),
});

export const invitationsSchema = z.looseObject({
  invitations: z.array(orgInviteRecordSchema),
  total: z.number(),
  pageCount: z.number(),
  servedPage: z.number(),
});

export function clampInvitationsPage(page: number | undefined): number {
  return clampListPage(page);
}

export function clampInvitationsPerPage(perPage: number | undefined): number {
  return clampListPerPage(perPage, {
    defaultPerPage: INVITES_PER_PAGE,
    maxPerPage: INVITATIONS_MAX_PER_PAGE,
  });
}

export function parseInvitationsParams(
  searchParams: URLSearchParams,
): Required<Pick<InvitationsListOptions, "page" | "perPage">> &
  Omit<InvitationsListOptions, "page" | "perPage"> {
  const perPage = clampInvitationsPerPage(
    parseInt(searchParams.get("perPage") ?? String(INVITES_PER_PAGE), 10),
  );
  const page = boundedPage(
    clampInvitationsPage(parseInt(searchParams.get("page") ?? "1", 10)),
    perPage,
  ).page;
  const sort = searchParams.get("sort")?.trim() || undefined;
  const email = parseTextFilterParam(searchParams, INVITE_EMAIL_KEY);
  const roles = multiSelectEnum(
    searchParams,
    INVITATIONS_ROLE_FILTER_KEY,
    MEMBER_ROLES,
  );

  return { page, perPage, sort, email, roles };
}
