import { z } from "zod";

import { AUDIT_ACTIONS } from "@/features/analytics/shared/audit/auditLogTypes";
import { tinybird } from "@/lib/tinybird/client";
import {
  dataroomScope,
  dataroomVerifiedScope,
  listPaging,
  nullableText,
  tinybirdDateTime,
} from "@/lib/tinybird/pipes/params";

// linkId dropped: the audit scope pipe never reads it — accepting it here
// would be a silent no-op filter. groupId IS read since the group-scoped
// All-tab filter landed.
const auditLogScope = dataroomVerifiedScope.omit({ linkId: true }).extend({
  dataroomId: z.string().max(64),
  since: tinybirdDateTime.optional(),
  groupId: z.string().max(64).optional(),
  viewId: z.string().max(256).optional(),
  actorType: z.enum(["VIEWER", "all"]).optional(),
  action: z.enum(AUDIT_ACTIONS).optional(),
  actors: z.string().max(20_000).optional(),
  actions: z.string().max(20_000).optional(),
  targets: z.string().max(20_000).optional(),
});

// Task history has its own pipes; the room log contract above is unchanged.
const taskAuditLogScope = auditLogScope.extend({
  taskId: z.string().max(100),
});

const auditLogRow = z.object({
  id: z.string(),
  timestamp: z.string(),
  action: z.string(),
  dataroomId: z.string().optional(),
  viewId: z.string().optional(),
  actorId: z.string(),
  actorType: z.string(),
  actorName: z.string(),
  targets: nullableText,
  metadata: nullableText,
});

export const dataroomAuditLogPipe = tinybird.buildPipe({
  pipe: "dataroom_audit_logs__v1",
  parameters: auditLogScope.extend(listPaging),
  data: auditLogRow,
});

export const dataroomAuditLogCountPipe = tinybird.buildPipe({
  pipe: "dataroom_audit_logs_count__v1",
  parameters: auditLogScope,
  data: z.object({ total: z.number() }),
});

export const dataroomTaskAuditLogPipe = tinybird.buildPipe({
  pipe: "dataroom_task_audit_logs__v1",
  parameters: taskAuditLogScope.extend(listPaging),
  data: auditLogRow,
});

export const dataroomTaskAuditLogCountPipe = tinybird.buildPipe({
  pipe: "dataroom_task_audit_logs_count__v1",
  parameters: taskAuditLogScope,
  data: z.object({ total: z.number() }),
});

export const dataroomAuditActorPipe = tinybird.buildPipe({
  pipe: "dataroom_audit_log_actor_filter_options__v1",
  parameters: auditLogScope.extend({
    search: z.string().max(200).optional(),
    limit: z.number().int().min(1).max(1000).optional(),
    include: z.string().max(20_000).optional(),
  }),
  data: z.object({ actorId: z.string(), actorName: z.string() }),
});

export const dataroomAuditTargetPipe = tinybird.buildPipe({
  pipe: "dataroom_audit_log_target_filter_options__v1",
  parameters: auditLogScope.extend({
    search: z.string().max(200).optional(),
    limit: z.number().int().min(1).max(1000).optional(),
    include: z.string().max(20_000).optional(),
  }),
  data: z.object({
    targetType: z.string(),
    targetId: z.string(),
    targetName: z.string().nullable(),
  }),
});

export const dataroomAuditActionPipe = tinybird.buildPipe({
  pipe: "dataroom_audit_log_action_filter_options__v1",
  parameters: auditLogScope.extend({
    limit: z.number().int().min(1).max(1000).optional(),
  }),
  data: z.object({
    action: z.string(),
    source: z.string().nullable(),
  }),
});

export const dataroomOverviewMetricsPipe = tinybird.buildPipe({
  pipe: "dataroom_overview_metrics__v1",
  parameters: dataroomScope.extend({
    verifiedOnly: z.boolean().optional(),
    asOf: z.string().optional(),
  }),
  data: z.object({
    totalViews: z.number(),
    uniqueViewers: z.number(),
    documentsViewed: z.number(),
    downloads: z.number(),
  }),
});

const dataroomViewerRow = z.object({
  viewId: z.string(),
  visitedAt: z.string(),
  actorId: z.string(),
  actorName: z.string(),
  targets: nullableText,
  metadata: nullableText,
  action: z.string(),
  targetType: nullableText,
  targetId: nullableText,
  viewerName: nullableText,
  viewerEmail: nullableText,
  targetLabel: nullableText,
});

/** Session label filters, JSON string arrays: labels can contain commas. */
const viewerSessionsScope = dataroomVerifiedScope.extend({
  viewers: z.string().optional(),
  targets: z.string().optional(),
});

export const dataroomViewersPipe = tinybird.buildPipe({
  pipe: "dataroom_viewers__v1",
  parameters: viewerSessionsScope.extend(listPaging),
  data: dataroomViewerRow,
});

export const dataroomViewersCountPipe = tinybird.buildPipe({
  pipe: "dataroom_viewers_count__v1",
  parameters: viewerSessionsScope,
  data: z.object({ total: z.number() }),
});

export const dataroomViewerFilterPipe = tinybird.buildPipe({
  pipe: "dataroom_viewers_filter_options__v1",
  parameters: dataroomVerifiedScope.extend({
    search: z.string().max(200).optional(),
    limit: z.number().int().min(1).max(1000).optional(),
    include: z.string().max(20_000).optional(),
  }),
  data: z.object({ viewerLabel: z.string(), sessions: z.number() }),
});

export const dataroomViewerTargetPipe = tinybird.buildPipe({
  pipe: "dataroom_viewers_target_filter_options__v1",
  parameters: dataroomVerifiedScope.extend({
    search: z.string().max(200).optional(),
    limit: z.number().int().min(1).max(1000).optional(),
    include: z.string().max(20_000).optional(),
  }),
  data: z.object({ targetLabel: z.string(), sessions: z.number() }),
});

const dataroomRecentVisitRow = z.object({
  viewId: z.string(),
  firstVisited: z.string(),
  lastVisited: z.string(),
  actorId: z.string(),
  actorName: z.string(),
  metadata: nullableText,
  viewerName: z.string(),
  viewerEmail: z.string(),
  documentsVisited: z.number(),
  documentIds: z.array(z.string()),
  downloads: z.coerce.number(),
  uploads: z.coerce.number(),
  uploadIds: z.array(z.string()),
  sortValue: z.string(),
});

const recentSessionsScope = dataroomVerifiedScope.extend({
  viewers: z.string().optional(),
  asOf: z.string().optional(),
});

export const RECENT_VISITS_SORT_COLUMNS = [
  "lastVisited",
  "firstVisited",
  "documentsVisited",
  "downloads",
  "uploads",
  "viewerSort",
] as const;

export const dataroomRecentVisitsPipe = tinybird.buildPipe({
  pipe: "dataroom_recent_visits__v1",
  parameters: recentSessionsScope.extend({
    sortBy: z.enum(RECENT_VISITS_SORT_COLUMNS).optional(),
    sortDesc: z.boolean().optional(),
    limit: z.number().int().min(1).max(1000).optional(),
    offset: z.number().int().optional(),
    cursorValue: z.string().optional(),
    cursorId: z.string().optional(),
  }),
  data: dataroomRecentVisitRow,
});

export const dataroomVisitsCountPipe = tinybird.buildPipe({
  pipe: "dataroom_recent_visits_count__v1",
  parameters: recentSessionsScope,
  data: z.object({ total: z.number() }),
});

export const dataroomRecentMetricsPipe = tinybird.buildPipe({
  pipe: "dataroom_recent_visits_metrics__v1",
  parameters: recentSessionsScope,
  data: z.object({
    totalSessions: z.number(),
    uniqueViewers: z.number(),
    totalDocumentsVisited: z.number(),
    totalDownloads: z.number(),
    totalUploads: z.number(),
  }),
});

export const dataroomMostVisitedPipe = tinybird.buildPipe({
  pipe: "dataroom_most_visited__v1",
  parameters: dataroomScope,
  data: z.object({
    documentId: z.string(),
    views: z.number(),
    visitors: z.number(),
    lastViewed: z.string().nullable(),
  }),
});
