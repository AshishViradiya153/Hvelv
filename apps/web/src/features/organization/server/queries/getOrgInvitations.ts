import "server-only";

import { asc, count, db, desc, eq, gt, ilike, sql, type SQL } from "@hvelv/db";
import { Invitation, Organization, User } from "@hvelv/db/schema";
import { boundedPage, boundedPageCount } from "@hvelv/shared/api/pagination";
import { escapeLikePattern } from "@hvelv/shared/lib/listParams";

import { pendingInviteWhere } from "@/features/billing/server";
import {
  clampInvitationsPage,
  clampInvitationsPerPage,
  type Invitations,
  type InvitationsListOptions,
  type OrgInviteRecord,
} from "@/features/organization/shared/members/invitations.ts";
import { andAll } from "@/lib/db/sqlPredicates";
import { tryParseColumnSortParam } from "@/lib/parsers/columnSortParam";
import { sqlTextList } from "@/lib/utils/sql";

export type PendingInvitesOptions = {
  organizationId: string;
} & InvitationsListOptions;

export type IncomingInvitesOptions = {
  userEmail: string;
} & InvitationsListOptions;

function mapInvitationRow(inv: {
  id: string;
  email: string;
  role: string | null;
  status: string;
  expiresAt: Date;
  createdAt: Date;
  User: { name: string | null; email: string };
  Organization?: { id: string; name: string; slug: string } | null | undefined;
}): OrgInviteRecord {
  return {
    id: inv.id,
    email: inv.email,
    role: (inv.role || "member") as OrgInviteRecord["role"],
    status: inv.status as OrgInviteRecord["status"],
    expiresAt: inv.expiresAt.toISOString(),
    createdAt: inv.createdAt.toISOString(),
    inviter: {
      user: {
        name: inv.User.name,
        email: inv.User.email,
      },
    },
    ...(inv.Organization
      ? {
          organization: {
            id: inv.Organization.id,
            name: inv.Organization.name,
            slug: inv.Organization.slug,
          },
        }
      : {}),
  };
}

function buildInvitationWhere(params: {
  base: SQL;
  email?: string | undefined;
  roles?: string[] | undefined;
}): SQL {
  const conds: SQL[] = [params.base];

  const search = params.email?.trim();
  if (search) {
    conds.push(ilike(Invitation.email, `%${escapeLikePattern(search)}%`));
  }

  if (params.roles?.length) {
    conds.push(
      sql`coalesce(${Invitation.role}, 'member') IN (${sqlTextList(params.roles)})`,
    );
  }

  return andAll(...conds);
}

function buildInvitationOrderBy(sort: string | undefined): SQL[] {
  const sortItems = sort ? tryParseColumnSortParam(sort) : undefined;
  const tie = asc(Invitation.id);
  const fallback = [asc(Invitation.expiresAt), tie];
  if (!sortItems || sortItems.length === 0) return fallback;

  const parts: SQL[] = [];
  for (const sortItem of sortItems) {
    const dir = sortItem.desc ? desc : asc;
    switch (sortItem.id) {
      case "role":
        parts.push(dir(sql`lower(coalesce(${Invitation.role}, 'member'))`));
        break;
      case "email":
        parts.push(dir(sql`lower(${Invitation.email})`));
        break;
      case "createdAt":
        parts.push(dir(Invitation.createdAt));
        break;
      case "expiresAt":
        parts.push(dir(Invitation.expiresAt));
        break;
      default:
        break;
    }
  }
  // Tie-break by id so pagination stays deterministic across pages.
  return parts.length > 0 ? [...parts, tie] : fallback;
}

async function queryInvitations(params: {
  base: SQL;
  email?: string | undefined;
  roles?: string[] | undefined;
  sort?: string | undefined;
  page: number;
  perPage: number;
  includeOrganization: boolean;
}): Promise<Invitations> {
  const where = buildInvitationWhere(params);
  const window = boundedPage(params.page, params.perPage);

  const select = {
    id: Invitation.id,
    email: Invitation.email,
    role: Invitation.role,
    status: Invitation.status,
    expiresAt: Invitation.expiresAt,
    createdAt: Invitation.createdAt,
    inviterName: User.name,
    inviterEmail: User.email,
    ...(params.includeOrganization
      ? {
          organizationId: Organization.id,
          orgName: Organization.name,
          orgSlug: Organization.slug,
        }
      : {}),
  } as const;

  const [total, rows] = await Promise.all([
    db
      .select({ count: count() })
      .from(Invitation)
      .innerJoin(User, eq(Invitation.inviterId, User.id))
      .where(where),
    db
      .select(select)
      .from(Invitation)
      .innerJoin(User, eq(Invitation.inviterId, User.id))
      .leftJoin(Organization, eq(Invitation.organizationId, Organization.id))
      .where(where)
      .orderBy(...buildInvitationOrderBy(params.sort))
      .offset(window.offset)
      .limit(window.perPage),
  ]);

  const totalCount = Number(total[0]?.count ?? 0);

  const rowForMap = (inv: (typeof rows)[number]) => ({
    id: inv.id,
    email: inv.email,
    role: inv.role,
    status: inv.status as OrgInviteRecord["status"],
    expiresAt: inv.expiresAt,
    createdAt: inv.createdAt,
    User: { name: inv.inviterName, email: inv.inviterEmail },
    ...(params.includeOrganization
      ? {
          Organization: inv.organizationId
            ? {
                id: inv.organizationId,
                name: inv.orgName ?? "",
                slug: inv.orgSlug ?? "",
              }
            : null,
        }
      : {}),
  });

  return {
    invitations: rows.map((inv) => mapInvitationRow(rowForMap(inv))),
    total: totalCount,
    pageCount: boundedPageCount(
      Math.ceil(totalCount / params.perPage),
      params.perPage,
    ),
    servedPage: window.page,
  };
}

export async function getPendingInvitations(
  params: PendingInvitesOptions,
): Promise<Invitations> {
  const page = clampInvitationsPage(params.page);
  const perPage = clampInvitationsPerPage(params.perPage);

  return queryInvitations({
    base:
      pendingInviteWhere(
        eq(Invitation.organizationId, params.organizationId),
      ) ?? eq(Invitation.organizationId, params.organizationId),
    email: params.email,
    roles: params.roles,
    sort: params.sort,
    page,
    perPage,
    includeOrganization: false,
  });
}

export async function countPendingInvites(
  organizationId: string,
): Promise<number> {
  return db.$count(
    Invitation,
    pendingInviteWhere(eq(Invitation.organizationId, organizationId)),
  );
}

export async function getIncomingInvitations(
  params: IncomingInvitesOptions,
): Promise<Invitations> {
  const page = clampInvitationsPage(params.page);
  const perPage = clampInvitationsPerPage(params.perPage);

  return queryInvitations({
    base: andAll(
      eq(Invitation.email, params.userEmail.trim().toLowerCase()),
      eq(Invitation.status, "pending"),
      gt(Invitation.expiresAt, new Date()),
    ),
    email: params.email,
    roles: params.roles,
    sort: params.sort,
    page,
    perPage,
    includeOrganization: true,
  });
}
