import "server-only";

import { db } from "@hvelv/db";

import { assertDateOrder } from "@/features/analytics/server/dataroom/params/dateOrder";
import {
  exportAuditViewers,
  queryAuditTargetOptions,
  queryAuditViewers,
  type AuditViewers,
} from "@/features/analytics/server/queries/audit-logs/auditViewers";
import {
  getRoomVisitDocs,
  type RoomVisitDocs,
} from "@/features/analytics/server/queries/visits/docs/dataroomVisitDocuments";
import {
  getMostVisitedDocuments,
  type MostVisited,
} from "@/features/analytics/server/queries/visits/docs/mostVisited";
import type { ApiActor } from "@/features/auth/server";

import {
  type MostVisitedFilters,
  type RoomScope,
  type RoomViewersFilters,
  type RoomVisitDocsFilters,
} from "./analyticsServiceShared";
import { requireScopedRoom, resolveListPageQuery } from "./analyticsTypes";

export async function listRoomViewers(
  actor: ApiActor,
  dataroomId: string,
  filters: RoomViewersFilters = {},
): Promise<AuditViewers | null> {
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

  return queryAuditViewers({
    dataroomId,
    organizationId: actor.organizationId,
    groupId: filters.groupId,
    linkId: filters.linkId,
    page: page.page,
    perPage: page.perPage,
    startDate: filters.startDate,
    endDate: filters.endDate,
    verifiedOnly: filters.verifiedOnly ?? false,
    viewers: filters.viewers,
    targets: filters.targets,
    includeTotal: filters.includeTotal,
    ...(filters.cursor ? { cursor: filters.cursor } : {}),
  });
}

/** Every matching viewer for an export, in list order, up to `maxRows`. */
export async function exportRoomViewers(
  actor: ApiActor,
  dataroomId: string,
  filters: Omit<RoomViewersFilters, "page" | "perPage" | "cursor">,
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
  return exportAuditViewers(
    {
      dataroomId,
      organizationId: actor.organizationId,
      groupId: filters.groupId,
      linkId: filters.linkId,
      startDate: filters.startDate,
      endDate: filters.endDate,
      verifiedOnly: filters.verifiedOnly ?? false,
      viewers: filters.viewers,
      targets: filters.targets,
    },
    maxRows,
  );
}

/** Target filter options for the room's viewers, searched server-side. */
export async function listRoomViewerTargets(
  actor: ApiActor,
  dataroomId: string,
  filters: RoomScope & {
    startDate?: Date | undefined;
    endDate?: Date | undefined;
    verifiedOnly?: boolean | undefined;
    search?: string | undefined;
    include?: string[] | undefined;
  },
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
  return queryAuditTargetOptions({
    dataroomId,
    organizationId: actor.organizationId,
    ...filters,
  });
}

export async function listMostVisited(
  actor: ApiActor,
  dataroomId: string,
  filters: MostVisitedFilters = {},
): Promise<MostVisited | null> {
  assertDateOrder(filters.startDate, filters.endDate);
  if (
    !(await requireScopedRoom(actor, dataroomId, { groupId: filters.groupId }))
  ) {
    return null;
  }

  const page = resolveListPageQuery(filters);

  return getMostVisitedDocuments({
    dataroomId,
    organizationId: actor.organizationId,
    groupId: filters.groupId,
    startDate: filters.startDate,
    endDate: filters.endDate,
    page: page.page,
    perPage: page.perPage,
    sortId: filters.sortId ?? "views",
    sortDesc: filters.sortDesc ?? true,
    documentName: filters.documentName,
    ...(filters.maxRows != null ? { maxRows: filters.maxRows } : {}),
  });
}

export async function listRoomVisitDocs(
  actor: ApiActor,
  dataroomId: string,
  viewId: string,
  filters: RoomVisitDocsFilters = {},
): Promise<RoomVisitDocs | null> {
  assertDateOrder(filters.startDate, filters.endDate);
  if (!(await requireScopedRoom(actor, dataroomId))) return null;

  // viewId must belong to this room+org. Otherwise a view from another
  // room in the same org would resolve and display.
  const sessionView = await db.query.View.findFirst({
    columns: { id: true },
    where: {
      id: viewId,
      organizationId: actor.organizationId,
      dataRoomId: dataroomId,
    },
  });
  if (!sessionView) return null;

  const page = resolveListPageQuery(filters);

  return getRoomVisitDocs({
    dataroomId,
    organizationId: actor.organizationId,
    viewId,
    page: page.page,
    perPage: page.perPage,
    startDate: filters.startDate,
    endDate: filters.endDate,
    ...(filters.cursor ? { cursor: filters.cursor } : {}),
  });
}
