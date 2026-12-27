import "server-only";

import { type PageQueryInput } from "@hvelv/shared/api/pagination";

import { assertDateOrder } from "@/features/analytics/server/dataroom/params/dateOrder";
import {
  getRecentVisitViewerOptions,
  type ViewerFilterOptions,
} from "@/features/analytics/server/queries/visits/visitors/recentVisits";
import type { AuditAction } from "@/features/analytics/shared/audit/auditLogTypes.ts";
import type {
  MostVisitedSortId,
  RecentVisitsSortId,
} from "@/features/analytics/shared/dataroom/reads/analytics.ts";
import type { ApiActor } from "@/features/auth/server";

import { requireScopedRoom } from "./analyticsTypes";

export type RoomScope = {
  groupId?: string | undefined;
  linkId?: string | undefined;
};

export type RoomOverviewFilters = {
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  groupId?: string | undefined;
  verifiedOnly?: boolean | undefined;
};

export type RoomVisitsFilters = PageQueryInput &
  RoomScope & {
    startDate?: Date | undefined;
    endDate?: Date | undefined;
    verifiedOnly?: boolean | undefined;
    cursor?: string | undefined;
    sortId?: RecentVisitsSortId | undefined;
    sortDesc?: boolean | undefined;
    viewers?: string[] | undefined;
  };

export type RoomAuditFilters = PageQueryInput & {
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  sinceDate?: Date | undefined;
  groupId?: string | undefined;
  action?: AuditAction | undefined;
  actorType?: "VIEWER" | "all" | undefined;
  viewId?: string | undefined;
  verifiedOnly?: boolean | undefined;
  cursor?: string | undefined;
  actors?: string[] | undefined;
  actions?: string[] | undefined;
  targets?: string[] | undefined;
  taskId?: string | undefined;
  includeTotal?: boolean | undefined;
  includeActionOptions?: boolean | undefined;
};

export type RoomViewersFilters = PageQueryInput &
  RoomScope & {
    startDate?: Date | undefined;
    endDate?: Date | undefined;
    verifiedOnly?: boolean | undefined;
    viewers?: string[] | undefined;
    targets?: string[] | undefined;
    cursor?: string | undefined;
    includeTotal?: boolean | undefined;
  };

export type MostVisitedFilters = PageQueryInput & {
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  groupId?: string | undefined;
  sortId?: MostVisitedSortId | undefined;
  sortDesc?: boolean | undefined;
  documentName?: string | undefined;
  maxRows?: number | undefined;
};

export type RoomVisitDocsFilters = PageQueryInput & {
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  cursor?: string | undefined;
};

export type LinkVisitsFilters = PageQueryInput & {
  since?: Date | undefined;
  until?: Date | undefined;
  verifiedOnly?: boolean | undefined;
  viewer?: string | undefined;
  cursor?: string | undefined;
};

export type DocumentVisitsFilters = PageQueryInput & {
  dataroomId?: string | undefined;
  since?: Date | undefined;
  until?: Date | undefined;
  verifiedOnly?: boolean | undefined;
  viewer?: string | undefined;
  downloadedOnly?: boolean | undefined;
  agreementOnly?: boolean | undefined;
  internalOnly?: boolean | undefined;
  incremental?: boolean | undefined;
  cursor?: string | undefined;
};

/** Viewer filter options for the room's visits, searched server-side. */
export async function listRoomVisitViewers(
  actor: ApiActor,
  dataroomId: string,
  filters: RoomScope & {
    startDate?: Date | undefined;
    endDate?: Date | undefined;
    verifiedOnly?: boolean | undefined;
    search?: string | undefined;
    include?: string[] | undefined;
  },
): Promise<ViewerFilterOptions | null> {
  assertDateOrder(filters.startDate, filters.endDate);
  if (
    !(await requireScopedRoom(actor, dataroomId, {
      groupId: filters.groupId,
      linkId: filters.linkId,
    }))
  ) {
    return null;
  }
  return getRecentVisitViewerOptions({
    dataroomId,
    organizationId: actor.organizationId,
    ...filters,
  });
}
