import "server-only";

import {
  and,
  asc,
  count,
  db,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  not,
  or,
  sql,
  type SQL,
} from "@hvelv/db";
import { dataRoomExcludedMember, Member, User } from "@hvelv/db/schema";
import { boundedPage, boundedPageCount } from "@hvelv/shared/api/pagination";
import { escapeLikePattern } from "@hvelv/shared/lib/escapeLike";

import {
  clampAccessPerPage,
  type AccessList,
  type AccessListOptions,
  type AccessMember,
} from "@/features/datarooms/shared/access/accessList.ts";
import { tryParseColumnSortParam } from "@/lib/parsers/columnSortParam";

import { roomVisibilityPredicate } from "../access/roomVisibility";

export type AccessOptions = {
  dataroomId: string;
  organizationId: string;
} & AccessListOptions;

export async function getAccess(params: AccessOptions): Promise<AccessList> {
  const { dataroomId, organizationId } = params;
  const perPage = clampAccessPerPage(params.perPage);
  const window = boundedPage(params.page ?? 1, perPage);
  const offset = window.offset;

  const excluded = exists(
    db
      .select({ one: sql`1` })
      .from(dataRoomExcludedMember)
      .where(
        and(
          eq(dataRoomExcludedMember.dataRoomId, dataroomId),
          eq(dataRoomExcludedMember.userId, Member.userId),
        ),
      ),
  );

  // Owners/admins bypass exclusion; members see non-excluded rooms.
  const effectiveAccess = roomVisibilityPredicate({
    role: Member.role,
    excluded,
  });

  const conditions: SQL[] = [eq(Member.organizationId, organizationId)];
  const search = params.user?.trim();
  if (search) {
    const pattern = `%${escapeLikePattern(search)}%`;
    const match = or(ilike(User.name, pattern), ilike(User.email, pattern));
    if (match) conditions.push(match);
  }
  if (params.roles && params.roles.length > 0) {
    conditions.push(inArray(Member.role, params.roles));
  }
  const accessFlags = params.access ?? [];
  if (accessFlags.length === 1) {
    conditions.push(
      accessFlags[0] === "false" ? not(effectiveAccess) : effectiveAccess,
    );
  }

  const where = and(...conditions);
  const displayName = sql`lower(trim(coalesce(nullif(${User.name}, ''), ${User.email})))`;
  const roleOrder = sql`case ${Member.role} when 'owner' then 0 when 'admin' then 1 else 2 end`;
  const hasAccessOrder = sql`case when ${effectiveAccess} then 1 else 0 end`;
  const sortItem = tryParseColumnSortParam(params.sort)?.[0];
  const direction = sortItem?.desc ? desc : asc;
  const orderBy = [
    sortItem?.id === "role"
      ? direction(roleOrder)
      : sortItem?.id === "access"
        ? direction(hasAccessOrder)
        : direction(displayName),
    asc(Member.id),
  ];

  const [rows, total] = await Promise.all([
    db
      .select({
        id: Member.id,
        userId: Member.userId,
        role: Member.role,
        createdAt: Member.createdAt,
        hasAccess: effectiveAccess,
        excluded: sql<boolean>`${excluded}`,
        user: {
          id: User.id,
          name: User.name,
          email: User.email,
          image: User.image,
        },
      })
      .from(Member)
      .innerJoin(User, eq(User.id, Member.userId))
      .where(where)
      .orderBy(...orderBy)
      .limit(perPage)
      .offset(offset),
    db
      .select({ value: count() })
      .from(Member)
      .innerJoin(User, eq(User.id, Member.userId))
      .where(where)
      .then((result) => result[0]?.value ?? 0),
  ]);

  const members: AccessMember[] = rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    role: row.role as "owner" | "admin" | "member",
    createdAt: row.createdAt.toISOString(),
    user: row.user,
    hasAccess: row.hasAccess,
    excluded: row.excluded,
  }));

  return {
    members,
    total,
    pageCount: boundedPageCount(Math.ceil(total / perPage), perPage),
    servedPage: window.page,
  };
}
