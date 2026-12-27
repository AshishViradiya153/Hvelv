import "server-only";

import {
  normalizeOptionSearch,
  OPTION_SEARCH_LIMIT,
} from "@hvelv/shared/lib/listParams";

import { runPipe } from "@/features/analytics/server/utils/analyticsHelpers";
import type { AuditLogFilterOption } from "@/features/analytics/shared/audit/auditDto";
import { displayRoomSessionAction } from "@/features/analytics/shared/audit/auditLogTypes.ts";
import {
  dataroomAuditActionPipe,
  dataroomAuditActorPipe,
  dataroomAuditTargetPipe,
} from "@/lib/tinybird/pipes";
import { formatDateForTinybird } from "@/lib/utils/text/format";

export type { AuditLogFilterOption } from "@/features/analytics/shared/audit/auditDto";

type OptionsScope = {
  dataroomId: string;
  organizationId: string;
  groupId?: string | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  verifiedOnly?: boolean | undefined;
  /** Viewer-only reads must not leak admin-only action options. */
  actorType?: "VIEWER" | undefined;
};

function tinybirdScope(scope: OptionsScope) {
  return {
    organizationId: scope.organizationId,
    dataroomId: scope.dataroomId,
    ...(scope.groupId && { groupId: scope.groupId }),
    ...(scope.startDate && { start: formatDateForTinybird(scope.startDate) }),
    ...(scope.endDate && { end: formatDateForTinybird(scope.endDate) }),
    ...(scope.verifiedOnly && { verifiedOnly: true }),
    ...(scope.actorType && { actorType: scope.actorType }),
  };
}

const OPTIONS_TTL_MS = 60_000;
const MAX_CACHED_SCOPES = 100;
const optionsCache = new Map<
  string,
  { expiresAt: number; options: AuditLogFilterOption[] }
>();

/** Shared 60s memo for option lists; callers always receive copies. */
function cachedOptions(
  key: string,
  load: () => Promise<AuditLogFilterOption[]>,
): Promise<AuditLogFilterOption[]> {
  const cached = optionsCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return Promise.resolve(cached.options.map((option) => ({ ...option })));
  }
  return load().then((options) => {
    optionsCache.set(key, {
      expiresAt: Date.now() + OPTIONS_TTL_MS,
      options,
    });
    if (optionsCache.size > MAX_CACHED_SCOPES) {
      const oldest = optionsCache.keys().next().value;
      if (oldest !== undefined) optionsCache.delete(oldest);
    }
    return options.map((option) => ({ ...option }));
  });
}

/** All actions in the log, as the table labels them. Call behind a room gate. */
export async function queryAuditActionOptions(
  scope: OptionsScope,
): Promise<AuditLogFilterOption[]> {
  const key = `action:${JSON.stringify(tinybirdScope(scope))}`;
  return cachedOptions(key, async () => {
    const rows = await runPipe(
      "dataroomAuditLogActionFilterOptions",
      dataroomAuditActionPipe({ ...tinybirdScope(scope), limit: 500 }),
    );
    const labels = new Set(
      rows.data.map((row) =>
        displayRoomSessionAction(row.action, row.source ?? undefined),
      ),
    );
    return [...labels]
      .map((value) => ({ value, label: value }))
      .toSorted((a, b) => a.label.localeCompare(b.label));
  });
}

/** Actors matching `search`, as the actor filter matches them. Call behind a room gate. */
export async function queryAuditActorOptions(
  scope: OptionsScope & {
    search?: string | undefined;
    viewersOnly?: boolean | undefined;
    include?: string[] | undefined;
  },
): Promise<AuditLogFilterOption[]> {
  const search = normalizeOptionSearch(scope.search);
  const pipeParams = {
    ...tinybirdScope(scope),
    ...(search && { search }),
    ...(scope.include?.length
      ? { include: JSON.stringify(scope.include) }
      : {}),
    ...(scope.viewersOnly && { actorType: "VIEWER" as const }),
    limit: OPTION_SEARCH_LIMIT,
  };
  return cachedOptions(`actor:${JSON.stringify(pipeParams)}`, async () => {
    const rows = await runPipe(
      "dataroomAuditLogActorFilterOptions",
      dataroomAuditActorPipe(pipeParams),
    );
    const seen = new Set<string>();
    return rows.data.flatMap((row) => {
      // Filter by stable actor id; the display name is only the label
      // (names collide across actors and change over time).
      const value = row.actorId || row.actorName;
      if (seen.has(value)) return [];
      seen.add(value);
      return [{ value, label: row.actorName }];
    });
  });
}

/** Distinct audit targets matching `search`. Call behind a room gate. */
export async function queryAuditLogTargetOptions(
  scope: OptionsScope & {
    search?: string | undefined;
    viewersOnly?: boolean | undefined;
    include?: string[] | undefined;
  },
): Promise<AuditLogFilterOption[]> {
  const search = normalizeOptionSearch(scope.search);
  const pipeParams = {
    ...tinybirdScope(scope),
    ...(search && { search }),
    ...(scope.include?.length
      ? { include: JSON.stringify(scope.include) }
      : {}),
    ...(scope.viewersOnly && { actorType: "VIEWER" as const }),
    limit: OPTION_SEARCH_LIMIT,
  };
  return cachedOptions(`target:${JSON.stringify(pipeParams)}`, async () => {
    const rows = await runPipe(
      "dataroomAuditLogTargetFilterOptions",
      dataroomAuditTargetPipe(pipeParams),
    );
    const seen = new Set<string>();
    return rows.data.flatMap((row) => {
      if (seen.has(row.targetId)) return [];
      seen.add(row.targetId);
      const label = row.targetName?.trim() || row.targetId.slice(0, 8);
      return [{ value: row.targetId, label }];
    });
  });
}
