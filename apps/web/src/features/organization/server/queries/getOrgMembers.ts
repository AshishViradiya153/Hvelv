import "server-only";

import {
  asc,
  count,
  db,
  desc,
  eq,
  ilike,
  inArray,
  notInArray,
  sql,
  type SQL,
} from "@hvelv/db";
import { dataRoomExcludedMember, Member, User } from "@hvelv/db/schema";
import { boundedPage, boundedPageCount } from "@hvelv/shared/api/pagination";
import {
  chunkList,
  containsLikePattern,
  escapeLikePattern,
  INCLUDE_IDS_CHUNK,
  OPTION_SEARCH_LIMIT,
} from "@hvelv/shared/lib/listParams";

import type { CreatedAtFilterOptions } from "@/features/content";
import { appendCreatedAtSql } from "@/features/content/server";
import {
  clampMembersPerPage,
  type OrgMembers,
  type OrgMembersListOptions,
} from "@/features/organization/shared/members";
import {
  type MemberOption,
  type MemberOptions,
} from "@/features/organization/shared/members/memberOptions.ts";
import {
  ALL_MEMBER_OPTIONS_MAX,
  MAX_FILTER_IDS,
} from "@/lib/constants/filterLimits";
import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { tryParseColumnSortParam } from "@/lib/parsers/columnSortParam";

type OrgMembersOptions = {
  organizationId: string;
  joinedAt?: CreatedAtFilterOptions | undefined;
} & OrgMembersListOptions;

function buildMemberWhere(params: {
  organizationId: string;
  user?: string | undefined;
  roles?: string[] | undefined;
  joinedAt?: CreatedAtFilterOptions | undefined;
}): SQL {
  const conds: SQL[] = [eq(Member.organizationId, params.organizationId)];

  const search = params.user?.trim();
  if (search) {
    const pattern = `%${escapeLikePattern(search)}%`;
    conds.push(orAll(ilike(User.name, pattern), ilike(User.email, pattern)));
  }

  if (params.roles?.length) {
    conds.push(inArray(Member.role, params.roles));
  }

  appendCreatedAtSql(conds, Member.createdAt, params.joinedAt);

  return andAll(...conds);
}

function buildMemberOrderBy(sort: string | undefined): SQL[] {
  const sortItems = sort ? tryParseColumnSortParam(sort) : undefined;
  const tie = asc(Member.id);
  const fallback = [
    asc(sql`lower(trim(coalesce(nullif(${User.name}, ''), ${User.email})))`),
    tie,
  ];
  if (!sortItems || sortItems.length === 0) return fallback;

  const parts: SQL[] = [];
  for (const sortItem of sortItems) {
    const dir = sortItem.desc ? desc : asc;
    switch (sortItem.id) {
      case "role":
        parts.push(
          dir(
            sql`case ${Member.role} when 'owner' then 0 when 'admin' then 1 else 2 end`,
          ),
        );
        break;
      case "createdAt":
        parts.push(dir(Member.createdAt));
        break;
      case "user":
        parts.push(
          dir(
            sql`lower(trim(coalesce(nullif(${User.name}, ''), ${User.email})))`,
          ),
        );
        break;
      default:
        break;
    }
  }
  return parts.length > 0 ? [...parts, tie] : fallback;
}

export async function getOrgMembers(
  params: OrgMembersOptions,
): Promise<OrgMembers> {
  const perPage = clampMembersPerPage(params.perPage);
  const window = boundedPage(params.page ?? 1, perPage);
  const where = buildMemberWhere(params);

  const [total, rows] = await Promise.all([
    db
      .select({ count: count() })
      .from(Member)
      .innerJoin(User, eq(Member.userId, User.id))
      .where(where),
    db
      .select({
        id: Member.id,
        userId: Member.userId,
        role: Member.role,
        createdAt: Member.createdAt,
        userName: User.name,
        userEmail: User.email,
        userImage: User.image,
      })
      .from(Member)
      .innerJoin(User, eq(Member.userId, User.id))
      .where(where)
      .orderBy(...buildMemberOrderBy(params.sort))
      .offset(window.offset)
      .limit(perPage),
  ]);

  const totalCount = Number(total[0]?.count ?? 0);

  return {
    members: rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      role: row.role as "owner" | "admin" | "member",
      createdAt: row.createdAt.toISOString(),
      user: {
        id: row.userId,
        name: row.userName,
        email: row.userEmail,
        image: row.userImage,
      },
    })),
    total: totalCount,
    pageCount: boundedPageCount(Math.ceil(totalCount / perPage), perPage),
    servedPage: window.page,
  };
}

function findMemberOptions(where: SQL, limit?: number) {
  const query = db
    .select({ id: Member.userId, name: User.name, email: User.email })
    .from(Member)
    .innerJoin(User, eq(Member.userId, User.id))
    .where(where)
    .orderBy(...buildMemberOrderBy(undefined));
  return limit === undefined ? query : query.limit(limit);
}

export async function getOrgMemberOptions(params: {
  organizationId: string;
  search?: string | undefined;
  includeIds?: string[] | undefined;
  all?: boolean | undefined;
  /** When set, only members who can actually see this room are returned. */
  dataRoomId?: string | undefined;
}): Promise<MemberOptions> {
  const base = eq(Member.organizationId, params.organizationId);
  let assignableWhere = base;

  if (params.dataRoomId) {
    const room = await db.query.dataRoom.findFirst({
      columns: { id: true },
      where: {
        id: params.dataRoomId,
        organizationId: params.organizationId,
      },
    });
    if (!room) return { members: [], truncated: false };

    // Excluded members cannot see the room.
    const hiddenByExclusion = db
      .select({ userId: dataRoomExcludedMember.userId })
      .from(dataRoomExcludedMember)
      .where(eq(dataRoomExcludedMember.dataRoomId, params.dataRoomId));
    assignableWhere = andAll(
      base,
      notInArray(Member.userId, hiddenByExclusion),
    );
  }

  if (params.all) {
    const rows = await findMemberOptions(
      assignableWhere,
      ALL_MEMBER_OPTIONS_MAX + 1,
    );
    return {
      members: rows.slice(0, ALL_MEMBER_OPTIONS_MAX),
      truncated: rows.length > ALL_MEMBER_OPTIONS_MAX,
    };
  }

  const search = containsLikePattern(params.search);
  const includeIds = [
    ...new Set((params.includeIds ?? []).filter((id) => id.length > 0)),
  ].slice(0, MAX_FILTER_IDS);

  const [matches, included] = await Promise.all([
    findMemberOptions(
      search
        ? andAll(
            assignableWhere,
            orAll(ilike(User.name, search), ilike(User.email, search)),
          )
        : assignableWhere,
      OPTION_SEARCH_LIMIT,
    ),
    includeIds.length
      ? Promise.all(
          chunkList(includeIds, INCLUDE_IDS_CHUNK).map((ids) =>
            findMemberOptions(andAll(base, inArray(Member.userId, ids))),
          ),
        ).then((chunks) => chunks.flat())
      : Promise.resolve([]),
  ]);

  const byId = new Map<string, MemberOption>();
  for (const row of matches) byId.set(row.id, row);
  for (const row of included) byId.set(row.id, row);

  return { members: [...byId.values()] };
}
