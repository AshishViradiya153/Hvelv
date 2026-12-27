import { setTimezoneParam } from "@/features/analytics/shared/versions/versionAnalyticsParams.ts";

export type AnalyticsQueryInput = {
  timeZone: string;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  groupId?: string | undefined;
  extra?: Record<string, string | number | boolean | undefined> | undefined;
};

function toSearchParams(input: AnalyticsQueryInput): URLSearchParams {
  const params = new URLSearchParams();

  setTimezoneParam(params, input.timeZone);

  if (input.startDate) {
    params.set("startDate", input.startDate.toISOString());
  }
  if (input.endDate) {
    params.set("endDate", input.endDate.toISOString());
  }
  if (input.groupId) {
    params.set("groupId", input.groupId);
  }

  if (input.extra) {
    for (const [key, value] of Object.entries(input.extra)) {
      if (value !== undefined) {
        params.set(key, String(value));
      }
    }
  }

  return params;
}

export function buildAnalyticsParams(
  input: AnalyticsQueryInput,
): Record<string, string> {
  const params = toSearchParams(input);
  return Object.fromEntries(params.entries());
}

/** The room's audit log and group detail must ask for the same viewer list; both build it here. */
export function buildRoomViewersParams(input: {
  timeZone: string;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  groupId?: string | undefined;
  page: number;
  perPage: number;
  cursor?: string | undefined;
  viewerFilters?: string[] | undefined;
  targets?: string[] | undefined;
  verifiedOnly?: boolean | undefined;
  /** The query key that carries the "verified only" flag. */
  verifiedKey?: string | undefined;
  /** The value that means "on". */
  verifiedValue?: string | undefined;
}): Record<string, string> {
  return {
    ...buildAnalyticsParams({
      timeZone: input.timeZone,
      startDate: input.startDate,
      endDate: input.endDate,
      groupId: input.groupId,
    }),
    page: String(input.page),
    perPage: String(input.perPage),
    // The v1 page envelope carries no pageCount/servedPage: ask for the
    // exact total so the dashboard can rebuild them.
    includeTotal: "true",
    ...(input.cursor?.trim() ? { cursor: input.cursor.trim() } : {}),
    ...(input.viewerFilters?.length
      ? { viewers: JSON.stringify(input.viewerFilters) }
      : {}),
    ...(input.targets?.length
      ? { targets: JSON.stringify(input.targets) }
      : {}),
    ...(input.verifiedOnly && input.verifiedKey
      ? { [input.verifiedKey]: input.verifiedValue ?? "1" }
      : {}),
  };
}

/** Shared builder: room list pages the log, per-view drill-down asks for one view's whole history. */
export function buildRoomAuditLogsParams(input: {
  timeZone: string;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  actorType: "all" | "VIEWER";
  groupId?: string | undefined;
  viewId?: string | undefined;
  page: number;
  perPage: number;
  cursor?: string | undefined;
  /** JSON-encoded on the wire: names can contain commas. */
  actors?: string[] | undefined;
  actions?: string[] | undefined;
  /** Target ids, JSON-encoded like actors. */
  targets?: string[] | undefined;
  /** One task's whole history; the server matches targets and metadata. */
  taskId?: string | undefined;
  verifiedOnly?: boolean | undefined;
  /** The query key that carries the "verified only" flag. */
  verifiedKey?: string | undefined;
  /** The value that means "on". */
  verifiedValue?: string | undefined;
}): Record<string, string> {
  return {
    ...(input.actors?.length ? { actors: JSON.stringify(input.actors) } : {}),
    ...(input.actions?.length
      ? { actions: JSON.stringify(input.actions) }
      : {}),
    ...(input.targets?.length
      ? { targets: JSON.stringify(input.targets) }
      : {}),
    ...(input.taskId ? { taskId: input.taskId } : {}),
    ...buildAnalyticsParams({
      timeZone: input.timeZone,
      startDate: input.startDate,
      endDate: input.endDate,
    }),
    actorType: input.actorType,
    ...(input.groupId ? { groupId: input.groupId } : {}),
    ...(input.viewId ? { viewId: input.viewId } : {}),
    page: String(input.page),
    perPage: String(input.perPage),
    ...(input.cursor?.trim() ? { cursor: input.cursor.trim() } : {}),
    ...(input.verifiedOnly && input.verifiedKey
      ? { [input.verifiedKey]: input.verifiedValue ?? "1" }
      : {}),
  };
}
