import "server-only";

import {
  boundedPage,
  type PageQuery,
  type PageQueryInput,
} from "@hvelv/shared/api/pagination";

import { hasRoomScope } from "@/features/analytics/server/dataroom/params/assertRoomScope";
import { type AuditLogEntry } from "@/features/analytics/server/queries/audit-logs/auditLogs";
import { type DataroomOverviewMetrics } from "@/features/analytics/server/queries/visits/docs/overviewMetrics";
import { type RecentVisit } from "@/features/analytics/server/queries/visits/visitors/recentVisits";
import {
  ANALYTICS_PAGE_OPTIONS,
  clampPerPage,
} from "@/features/analytics/shared/dataroom/reads/analytics";
import type { ApiActor } from "@/features/auth/server";
import { findDataroom } from "@/features/datarooms/server";

import { type RoomScope } from "./analyticsServiceShared";

export type RoomOverview = DataroomOverviewMetrics;

export type RoomVisit = RecentVisit;

export type RoomAuditEntry = AuditLogEntry;

/** One analytics bound: perPage ≤ cap, page ≤ offset wall — `servedPage` never lies. */
export function resolveListPageQuery(
  filters: PageQueryInput & { cursor?: string | undefined },
): PageQuery {
  const window = boundedPage(
    filters.page ?? 1,
    clampPerPage(filters.perPage),
    ANALYTICS_PAGE_OPTIONS,
  );
  return { page: window.page, perPage: window.perPage };
}

export async function requireScopedRoom(
  actor: ApiActor,
  dataroomId: string,
  scope: RoomScope = {},
): Promise<boolean> {
  if (actor.linkIds) return false;
  const [roomOk, inScope] = await Promise.all([
    // Always recheck ownership/visibility: there is no gateway-set fast path
    // to trust (a stale actor field would outlive the room's own load).
    findDataroom(actor, dataroomId).then(Boolean),
    hasRoomScope({
      dataroomId,
      organizationId: actor.organizationId,
      groupId: scope.groupId,
      linkId: scope.linkId,
    }),
  ]);
  return roomOk && inScope;
}
