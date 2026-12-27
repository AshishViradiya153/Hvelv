import "server-only";

import { db } from "@hvelv/db";

import { assertDateOrder } from "@/features/analytics/server/dataroom/params/dateOrder";
import {
  queryAuditActionOptions,
  queryAuditActorOptions,
  queryAuditLogTargetOptions,
  type AuditLogFilterOption,
} from "@/features/analytics/server/queries/audit-logs/auditLogOptions";
import {
  exportAuditLogs,
  queryAuditLogs,
  type AuditLogs,
} from "@/features/analytics/server/queries/audit-logs/auditLogs";
import type { ApiActor } from "@/features/auth/server";
import { featureAllowed } from "@/features/billing/server";
import { ApiError } from "@/lib/api/errors";

import { type RoomAuditFilters } from "./analyticsServiceShared";
import { requireScopedRoom, resolveListPageQuery } from "./analyticsTypes";

export async function listRoomAuditLogs(
  actor: ApiActor,
  dataroomId: string,
  filters: RoomAuditFilters = {},
): Promise<AuditLogs | null> {
  assertDateOrder(filters.startDate, filters.endDate);
  assertDateOrder(filters.sinceDate, filters.endDate, {
    start: "since",
    end: "end",
  });
  if (
    !(await requireScopedRoom(actor, dataroomId, { groupId: filters.groupId }))
  )
    return null;

  // Plan gate before resource probes: a 404-vs-403 split on a guessed
  // viewId must never become a view-existence oracle for locked orgs.
  const actorType = filters.actorType ?? "all";
  // verifiedOnly narrows the effective result to verified viewers only,
  // so it never needs the full-log entitlement.
  if (
    actorType === "all" &&
    !filters.verifiedOnly &&
    !(await featureAllowed(actor.organizationId, "fullAuditLogs"))
  ) {
    throw new ApiError({
      code: "forbidden",
      message: "Full audit logs require the Advanced plan or higher.",
    });
  }

  if (filters.viewId) {
    const scopedView = await db.query.View.findFirst({
      columns: { id: true },
      where: {
        id: filters.viewId,
        organizationId: actor.organizationId,
        dataRoomId: dataroomId,
      },
    });
    if (!scopedView) return null;
  }

  const page = resolveListPageQuery(filters);
  if (filters.sinceDate) {
    if (page.page > 1) {
      throw new ApiError({
        code: "bad_request",
        message: "`page` is not supported with `since`",
      });
    }
    if (filters.verifiedOnly) {
      throw new ApiError({
        code: "bad_request",
        message: "`verifiedOnly` cannot be used with `since`",
      });
    }
  }

  const auditLogs = await queryAuditLogs({
    dataroomId,
    organizationId: actor.organizationId,
    ...(filters.groupId ? { groupId: filters.groupId } : {}),
    page: page.page,
    perPage: page.perPage,
    action: filters.action,
    actorType,
    viewId: filters.viewId,
    startDate: filters.startDate,
    endDate: filters.endDate,
    sinceDate: filters.sinceDate,
    verifiedOnly: filters.verifiedOnly ?? false,
    ...(filters.cursor ? { cursor: filters.cursor } : {}),
    ...(filters.actors?.length ? { actors: filters.actors } : {}),
    ...(filters.actions?.length ? { actions: filters.actions } : {}),
    ...(filters.targets?.length ? { targets: filters.targets } : {}),
    ...(filters.taskId ? { taskId: filters.taskId } : {}),
    includeTotal: filters.includeTotal,
  });

  // Incremental delta pollers want rows only; the action list feeds the
  // interactive filter bar, so it is added to the paged reads.
  if (filters.sinceDate) return auditLogs;
  if (filters.includeActionOptions === false) return auditLogs;

  const actionOptions = await queryAuditActionOptions({
    dataroomId,
    organizationId: actor.organizationId,
    ...(filters.groupId ? { groupId: filters.groupId } : {}),
    startDate: filters.startDate,
    endDate: filters.endDate,
    verifiedOnly: filters.verifiedOnly,
    ...(actorType === "VIEWER" && { actorType: "VIEWER" as const }),
  });
  return { ...auditLogs, actionOptions };
}

/** Org-scoped audit rows live under the empty dataroomId; the same pipe serves them when scoped by org
 * only. Callers gate with security:audit_logs. */

/** Actor filter options for the room's audit log, searched server-side. */
export async function listRoomAuditActors(
  actor: ApiActor,
  dataroomId: string,
  filters: {
    startDate?: Date | undefined;
    endDate?: Date | undefined;
    groupId?: string | undefined;
    verifiedOnly?: boolean | undefined;
    search?: string | undefined;
    include?: string[] | undefined;
  },
): Promise<{ options: AuditLogFilterOption[] } | null> {
  assertDateOrder(filters.startDate, filters.endDate);
  if (
    !(await requireScopedRoom(actor, dataroomId, { groupId: filters.groupId }))
  )
    return null;
  // Without the full log, admin actors are not the caller's to list.
  const fullLog = await featureAllowed(actor.organizationId, "fullAuditLogs");
  return {
    options: await queryAuditActorOptions({
      dataroomId,
      organizationId: actor.organizationId,
      ...filters,
      ...(fullLog ? {} : { viewersOnly: true }),
    }),
  };
}

/** Target filter options for the room's audit log, searched server-side. */
export async function listRoomAuditTargets(
  actor: ApiActor,
  dataroomId: string,
  filters: {
    startDate?: Date | undefined;
    endDate?: Date | undefined;
    groupId?: string | undefined;
    verifiedOnly?: boolean | undefined;
    search?: string | undefined;
    include?: string[] | undefined;
  },
): Promise<{ options: AuditLogFilterOption[] } | null> {
  assertDateOrder(filters.startDate, filters.endDate);
  if (
    !(await requireScopedRoom(actor, dataroomId, { groupId: filters.groupId }))
  )
    return null;
  const fullLog = await featureAllowed(actor.organizationId, "fullAuditLogs");
  return {
    options: await queryAuditLogTargetOptions({
      dataroomId,
      organizationId: actor.organizationId,
      ...filters,
      ...(fullLog ? {} : { viewersOnly: true }),
    }),
  };
}

/** Every matching audit entry for an export, gated exactly like the list. */
export async function exportRoomAuditLogs(
  actor: ApiActor,
  dataroomId: string,
  filters: Omit<
    RoomAuditFilters,
    "page" | "perPage" | "cursor" | "sinceDate" | "viewId"
  >,
  maxRows: number,
) {
  assertDateOrder(filters.startDate, filters.endDate);
  if (
    !(await requireScopedRoom(actor, dataroomId, { groupId: filters.groupId }))
  )
    return null;
  const actorType = filters.actorType ?? "all";
  if (
    actorType === "all" &&
    !filters.verifiedOnly &&
    !(await featureAllowed(actor.organizationId, "fullAuditLogs"))
  ) {
    throw new ApiError({
      code: "forbidden",
      message: "Full audit logs require the Advanced plan or higher.",
    });
  }
  return exportAuditLogs(
    {
      dataroomId,
      organizationId: actor.organizationId,
      groupId: filters.groupId,
      startDate: filters.startDate,
      endDate: filters.endDate,
      actorType,
      verifiedOnly: filters.verifiedOnly ?? false,
      actors: filters.actors,
      actions: filters.actions,
      targets: filters.targets,
    },
    maxRows,
  );
}
