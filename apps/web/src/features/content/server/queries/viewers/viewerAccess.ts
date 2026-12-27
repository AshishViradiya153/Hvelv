import "server-only";

import { db, sql, type SQL } from "@hvelv/db";
import { Viewer as ViewerTable } from "@hvelv/db/schema";

import {
  documentMemberAccessSql,
  personalOnlySql,
} from "@/lib/api/documentOwnership";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

export type ViewerAccessScope = {
  organizationId: string;
  callerUserId?: string | undefined;
  callerMemberRole?: string | undefined;
  callerScope?: "ALL" | "SHARED" | undefined;
};

type AccessibleAggregate = {
  views: number;
  uploads: number;
  lastActivity: Date | null;
  lastViewerName: string | null;
};

export function isRestrictedViewerScope(scope: ViewerAccessScope): boolean {
  return Boolean(scope.callerUserId) && scope.callerScope !== "ALL";
}

function roomVisibleSql(scope: ViewerAccessScope, roomId: SQL): SQL {
  if (!isRestrictedViewerScope(scope) || !scope.callerUserId) return sql`true`;
  return sql`(
    ${roomId} is null
    or not exists (
      select 1 from "dataRoomExcludedMember" e
      where e."dataRoomId" = ${roomId}
        and e."userId" = ${scope.callerUserId}
    )
  )`;
}

function linkRoomVisibleSql(scope: ViewerAccessScope, linkId: SQL): SQL {
  if (!isRestrictedViewerScope(scope) || !scope.callerUserId) return sql`true`;
  return sql`not exists (
    select 1 from "Link" l
    where l.id = ${linkId}
      and l."organizationId" = ${scope.organizationId}
      and exists (
        select 1 from "dataRoomExcludedMember" e
        where e."dataRoomId" = l."dataRoomId"
          and e."userId" = ${scope.callerUserId}
      )
  )`;
}

export function accessibleViewSql(scope: ViewerAccessScope, alias: SQL): SQL {
  const documentVisible = !scope.callerUserId
    ? sql`true`
    : sql`(
        ${alias}."documentId" is null
        or (
          not ${personalOnlySql(scope.organizationId, scope.callerUserId, sql`${alias}."documentId"`)}
          and ${
            isRestrictedViewerScope(scope)
              ? sql`exists (
                  select 1 from "document"
                  where "document"."id" = ${alias}."documentId"
                    and "document"."organizationId" = ${scope.organizationId}
                    and ${documentMemberAccessSql(scope.callerUserId, scope.organizationId)}
                )`
              : sql`true`
          }
        )
      )`;
  return andAll(
    sql`${alias}."organizationId" = ${scope.organizationId}`,
    sql`${alias}."isArchived" = false`,
    roomVisibleSql(scope, sql`${alias}."dataRoomId"`),
    linkRoomVisibleSql(scope, sql`${alias}."linkId"`),
    documentVisible,
  );
}

function accessibleUploadSql(scope: ViewerAccessScope, alias: SQL): SQL {
  const documentVisible =
    isRestrictedViewerScope(scope) && scope.callerUserId
      ? sql`exists (
          select 1 from "document"
          where "document"."id" = ${alias}.id
            and "document"."organizationId" = ${scope.organizationId}
            and ${documentMemberAccessSql(scope.callerUserId, scope.organizationId)}
        )`
      : sql`true`;
  return andAll(
    sql`${alias}."organizationId" = ${scope.organizationId}`,
    sql`${alias}.status = 'active'`,
    sql`${alias}."isArchived" = false`,
    sql`${alias}."isAgreement" = false`,
    ...(scope.callerUserId
      ? [
          sql`not ${personalOnlySql(scope.organizationId, scope.callerUserId, sql`${alias}.id`)}`,
        ]
      : []),
    documentVisible,
  );
}

export function viewerActivitySql(scope: ViewerAccessScope): SQL {
  if (!isRestrictedViewerScope(scope)) return sql`true`;
  return orAll(
    sql`exists (
      select 1 from "View" v
      where v."viewerId" = ${ViewerTable.id}
        and ${accessibleViewSql(scope, sql`v`)}
    )`,
    sql`exists (
      select 1 from "document" d
      where d."uploadedByViewerId" = ${ViewerTable.id}
        and ${accessibleUploadSql(scope, sql`d`)}
    )`,
  );
}

export function accessibleViewCountSql(scope: ViewerAccessScope): SQL {
  return sql`(
    select count(*)::int
    from "View" v
    where v."viewerId" = ${ViewerTable.id}
      and ${accessibleViewSql(scope, sql`v`)}
  )`;
}

export function accessibleUploadCountSql(scope: ViewerAccessScope): SQL {
  return sql`(
    select count(*)::int
    from "document" d
    where d."uploadedByViewerId" = ${ViewerTable.id}
      and ${accessibleUploadSql(scope, sql`d`)}
  )`;
}

export function accessibleLastActivitySql(scope: ViewerAccessScope): SQL {
  return sql`(
    select max(v."viewedAt")
    from "View" v
    where v."viewerId" = ${ViewerTable.id}
      and ${accessibleViewSql(scope, sql`v`)}
  )`;
}

export async function loadAccessibleAggregates(
  organizationId: string,
  viewerIds: string[],
  callerUserId: string | undefined,
  callerMemberRole?: string | undefined,
  callerScope?: "ALL" | "SHARED" | undefined,
): Promise<Map<string, AccessibleAggregate>> {
  const aggregates = new Map<string, AccessibleAggregate>(
    viewerIds.map((id) => [
      id,
      { views: 0, uploads: 0, lastActivity: null, lastViewerName: null },
    ]),
  );
  if (!callerUserId || viewerIds.length === 0) return aggregates;
  const scope = {
    organizationId,
    callerUserId,
    callerMemberRole,
    callerScope,
  };
  const [viewRows, uploadRows] = await Promise.all([
    db.execute<{
      viewerId: string;
      views: number;
      lastActivity: Date | string | null;
      lastViewerName: string | null;
    }>(sql`
      select
        v."viewerId",
        count(*) filter (where ${accessibleViewSql(scope, sql`v`)}) as views,
        max(v."viewedAt") filter (
          where ${accessibleViewSql(scope, sql`v`)}
        ) as "lastActivity",
        (
          array_agg(v."viewerName" order by v."viewedAt" desc, v.id desc)
            filter (where ${accessibleViewSql(scope, sql`v`)})
        )[1] as "lastViewerName"
      from "View" v
      where v."organizationId" = ${organizationId}
        and v."viewerId" in (${sql.join(
          viewerIds.map((id) => sql`${id}`),
          sql`, `,
        )})
      group by v."viewerId"
    `),
    db.execute<{ viewerId: string; uploads: number }>(sql`
      select
        d."uploadedByViewerId" as "viewerId",
        count(*) as uploads
      from "document" d
      where d."uploadedByViewerId" in (${sql.join(
        viewerIds.map((id) => sql`${id}`),
        sql`, `,
      )})
        and ${accessibleUploadSql(scope, sql`d`)}
      group by d."uploadedByViewerId"
    `),
  ]);
  for (const row of viewRows.rows) {
    const aggregate = aggregates.get(row.viewerId);
    if (!aggregate) continue;
    aggregate.views = Number(row.views);
    aggregate.lastActivity = row.lastActivity
      ? new Date(row.lastActivity)
      : null;
    aggregate.lastViewerName = row.lastViewerName ?? null;
  }
  for (const row of uploadRows.rows) {
    const aggregate = aggregates.get(row.viewerId);
    if (aggregate) aggregate.uploads = Number(row.uploads);
  }
  return aggregates;
}
