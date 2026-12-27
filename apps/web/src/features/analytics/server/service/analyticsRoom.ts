import "server-only";

import { assertDateOrder } from "@/features/analytics/server/dataroom/params/dateOrder";
import { getOverviewMetrics } from "@/features/analytics/server/queries/visits/docs/overviewMetrics";
import {
  exportRecentVisits,
  getRecentVisits,
  type RecentVisits,
} from "@/features/analytics/server/queries/visits/visitors/recentVisits";
import type { ApiActor } from "@/features/auth/server";

import {
  type RoomOverviewFilters,
  type RoomVisitsFilters,
} from "./analyticsServiceShared";
import {
  requireScopedRoom,
  resolveListPageQuery,
  type RoomOverview,
} from "./analyticsTypes";

export async function getRoomOverview(
  actor: ApiActor,
  dataroomId: string,
  filters: RoomOverviewFilters = {},
): Promise<RoomOverview | null> {
  assertDateOrder(filters.startDate, filters.endDate);
  if (
    !(await requireScopedRoom(actor, dataroomId, { groupId: filters.groupId }))
  ) {
    return null;
  }

  return getOverviewMetrics({
    dataroomId,
    organizationId: actor.organizationId,
    startDate: filters.startDate,
    endDate: filters.endDate,
    groupId: filters.groupId,
    verifiedOnly: filters.verifiedOnly,
  });
}

export async function listRoomVisits(
  actor: ApiActor,
  dataroomId: string,
  filters: RoomVisitsFilters = {},
): Promise<RecentVisits | null> {
  assertDateOrder(filters.startDate, filters.endDate);
  if (
    !(await requireScopedRoom(actor, dataroomId, {
      groupId: filters.groupId,
      linkId: filters.linkId,
    }))
  ) {
    return null;
  }

  const page = resolveListPageQuery(filters);

  return getRecentVisits({
    dataroomId,
    organizationId: actor.organizationId,
    groupId: filters.groupId,
    linkId: filters.linkId,
    startDate: filters.startDate,
    endDate: filters.endDate,
    page: page.page,
    perPage: page.perPage,
    sortId: filters.sortId ?? "lastVisited",
    sortDesc: filters.sortDesc ?? true,
    verifiedOnly: filters.verifiedOnly ?? false,
    ...(filters.cursor ? { cursor: filters.cursor } : {}),
    ...(filters.viewers?.length ? { viewers: filters.viewers } : {}),
  });
}

/** Every matching visit for an export, in list order, up to `maxRows`. */
export async function exportRoomVisits(
  actor: ApiActor,
  dataroomId: string,
  filters: Omit<RoomVisitsFilters, "page" | "perPage" | "cursor">,
  maxRows: number,
) {
  assertDateOrder(filters.startDate, filters.endDate);
  if (
    !(await requireScopedRoom(actor, dataroomId, {
      groupId: filters.groupId,
      linkId: filters.linkId,
    }))
  ) {
    return null;
  }
  return exportRecentVisits(
    {
      dataroomId,
      organizationId: actor.organizationId,
      groupId: filters.groupId,
      linkId: filters.linkId,
      startDate: filters.startDate,
      endDate: filters.endDate,
      sortId: filters.sortId ?? "lastVisited",
      sortDesc: filters.sortDesc ?? true,
      verifiedOnly: filters.verifiedOnly ?? false,
      ...(filters.viewers?.length ? { viewers: filters.viewers } : {}),
    },
    maxRows,
  );
}
