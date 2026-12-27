import { z } from "zod";

import { organizationIdSchema } from "@hvelv/shared/lib/ids";

import { normalizeViewsBucket } from "@/features/analytics/shared/insights/viewsOverTime";
import { tinybird } from "@/lib/tinybird/client";
import {
  dataroomScope,
  nullableText,
  range,
  versionScope,
  viewIds,
} from "@/lib/tinybird/pipes/params";

export const getViewPageDuration = tinybird.buildPipe({
  pipe: "view_page_duration__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      documentId: z.string(),
      viewId: z.string(),
      ...range,
    })
    .strict(),
  data: z.object({
    pageNumber: z.string(),
    sumDuration: z.number(), // Total duration in milliseconds
    versionNumber: z.number().optional(),
  }),
});

export const getVersionAvgPageDuration = tinybird.buildPipe({
  pipe: "version_avg_page_duration__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      documentId: z.string(),
      ...versionScope,
      viewIds: z.array(z.string()).optional(),
      ...range,
    })
    .strict(),
  data: z.object({
    pageNumber: z.string(),
    versionNumber: z.number().int(),
    sumDuration: z.number(), // Sum across views, in milliseconds
    viewCount: z.number().int(),
  }),
});

export const getViewUserAgent = tinybird.buildPipe({
  pipe: "view_user_agent__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      viewId: z.string(),
      documentId: z.string().optional(),
    })
    .strict(),
  data: z.object({
    ipAddress: nullableText,
    ua: nullableText,
    browser: nullableText,
    os: nullableText,
    device: nullableText,
    city: nullableText,
    country: nullableText,
    region: nullableText,
  }),
});

/** `uniquePagesCount` is only populated for PDFs, which read page_views__v1. */
export const getDocumentVisits = tinybird.buildPipe({
  pipe: "doc_visits__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      documentId: z.string(),
      viewIds: z.array(z.string()).optional(),
      limit: z.number().int().min(1).max(50_000).optional(),
      ...versionScope,
      ...range,
    })
    .strict(),
  data: z.object({
    viewId: z.string(),
    sumDuration: z.number(), // Total duration in milliseconds
    uniquePagesCount: z.number(),
    versionNumber: z.number().optional(),
  }),
});

/** Same events scoped by views, so a page of visits is one range scan, not one per document. */
export const getDocumentVisitsByView = tinybird.buildPipe({
  pipe: "doc_visits_by_view__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      viewIds,
      limit: z.number().int().min(1).max(50_000).optional(),
      ...versionScope,
      ...range,
    })
    .strict(),
  data: z.object({
    viewId: z.string(),
    sumDuration: z.number(), // Total duration in milliseconds
    uniquePagesCount: z.number(),
    versionNumber: z.number().optional(),
  }),
});

/** The view-keyed projection of the playback events. */
export const getVideoVisitsByView = tinybird.buildPipe({
  pipe: "video_visits_by_view__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      viewIds,
      ...range,
    })
    .strict(),
  data: z.object({
    viewId: z.string(),
    sumDuration: z.number(), // Total watch time in milliseconds (includes replays)
    uniqueDuration: z.number(), // Unique watch time in milliseconds (completion)
    versionNumber: z.number().optional(),
  }),
});

/** Raw per-view engagement; `kind` picks page or media, with completion derived server-side like core metrics. */
export const getDocumentViewerEngagement = tinybird.buildPipe({
  pipe: "document_viewer_engagement__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      documentId: z.string().min(1),
      kind: z.enum(["page", "video"]),
      ...versionScope,
      viewIds: z.array(z.string()).optional(),
      ...range,
    })
    .strict(),
  data: z.object({
    viewerId: z.string(),
    viewId: z.string(),
    versionNumber: z.number().int(),
    sumDuration: z.number(), // Milliseconds, including replays.
    uniquePagesCount: z.number().int(), // Page docs only; 0 for media.
    uniqueDuration: z.number(), // De-overlapped milliseconds; media only.
  }),
});

/** Last completed download time per viewer for one document. */
export const getDocumentViewerDownloads = tinybird.buildPipe({
  pipe: "document_viewer_downloads__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      documentId: z.string().min(1),
      dataroomId: z.string().optional(),
      groupId: z.string().optional(),
      linkId: z.string().optional(),
      viewerIds: z.array(z.string()).optional(),
      versionNumbers: z.array(z.number().int()).optional(),
      limit: z.number().int().positive().max(1000).optional(),
      ...range,
    })
    .strict(),
  data: z.object({
    viewerId: z.string(),
    lastDownloaded: z.string(),
  }),
});

export const getVideoPlaybackSegments = tinybird.buildPipe({
  pipe: "video_playback_segments__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      documentId: z.string(),
      viewId: z.string(),
      ...range,
    })
    .strict(),
  data: z.object({
    startTime: z.number(), // Start time in seconds
    endTime: z.number(), // End time in seconds
    versionNumber: z.number().optional(),
    time: z.number(), // Unix timestamp in milliseconds
    playbackRate: z.number().optional(), // 100 = 1.0x, 150 = 1.5x, …
    volume: z.number().optional(), // 0-100
    isMuted: z.number().optional(), // 0 or 1
    isFocused: z.number().optional(), // 0 or 1
    isFullscreen: z.number().optional(), // 0 or 1
  }),
});

export const getVersionPlaybackDropoff = tinybird.buildPipe({
  pipe: "version_playback_dropoff__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      documentId: z.string(),
      ...versionScope,
      viewIds: z.array(z.string()).optional(),
      ...range,
      bucketSize: z.number().int().min(1).max(1800).optional(),
      maxReach: z.number().int().min(0).optional(),
    })
    .strict(),
  data: z.object({
    startTime: z.number(), // Bucket start in seconds
    versionNumber: z.number().int(),
    uniqueViews: z.number(), // Distinct views reaching this bucket (uniqCombined64, approximate)
    totalViews: z.number(), // (view, bucket) hits, so replays count again: the chart stacks total - unique
    bucketSize: z.number().optional(),
  }),
});

export const getVersionPlaybackMaxReach = tinybird.buildPipe({
  pipe: "version_playback_max_reach__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      documentId: z.string(),
      ...versionScope,
      viewIds: z.array(z.string()).optional(),
      ...range,
    })
    .strict(),
  data: z.object({
    reach: z.number(),
  }),
});

/** One round trip for totals/bounce/completion on the pipe's deduplicated population; callers must pass
 * pageCount (single-version scope) or completion reports 0%. */
export const getVersionCoreMetrics = tinybird.buildPipe({
  pipe: "version_core_metrics__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      documentId: z.string(),
      ...versionScope,
      viewIds: z.array(z.string()).optional(),
      pageCount: z.number().int().min(0).optional(),
      ...range,
    })
    .strict(),
  data: z.object({
    totalViews: z.number(),
    avgDurationMinutes: z.number(),
    avgDurationSeconds: z.number(),
    totalDurationMs: z.number(),
    bouncedViews: z.number(),
    avgCompletionPercentage: z.number(),
  }),
});

export const getVersionBounceMetrics = tinybird.buildPipe({
  pipe: "version_bounce_metrics__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      documentId: z.string(),
      ...versionScope,
      viewIds: z.array(z.string()).optional(),
      ...range,
    })
    .strict(),
  data: z.object({
    totalViews: z.number(),
    bouncedViews: z.number(),
  }),
});

/** One point per local day/week/month; the pipe resolves identity, the server only fills empty buckets. */
const viewsOverTimePipeDataSchema = z
  .object({
    bucket: z.string().optional(),
    day: z.string().optional(),
    views: z.number(),
    visitors: z.number().optional(),
    newVisitors: z.number().optional(),
    returningVisitors: z.number().optional(),
    openedViews: z.number().optional(),
    bouncedViews: z.number().optional(),
    // visitorKeys mode (chunked scoped reads): exact sets for merging.
    visitorKeys: z.array(z.string()).optional(),
    newVisitorKeys: z.array(z.string()).optional(),
  })
  .transform((row) => ({
    bucket: normalizeViewsBucket(row.bucket ?? row.day),
    views: row.views,
    visitors: row.visitors ?? row.visitorKeys?.length ?? 0,
    newVisitors: row.newVisitors ?? row.newVisitorKeys?.length ?? 0,
    returningVisitors:
      row.returningVisitors ??
      Math.max(
        0,
        (row.visitorKeys?.length ?? 0) - (row.newVisitorKeys?.length ?? 0),
      ),
    visitorKeys: row.visitorKeys,
    newVisitorKeys: row.newVisitorKeys,
  }));

export const getVersionViewsOverTime = tinybird.buildPipe({
  pipe: "version_views_over_time__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      documentId: z.string(),
      ...versionScope,
      viewIds: z.array(z.string()).optional(),
      ...range,
      granularity: z.enum(["day", "week", "month"]).optional(),
      timezone: z.string().min(1).optional(),
      limit: z.number().int().min(1).max(2000).optional(),
      visitorKeys: z.string().optional(),
    })
    .strict(),
  data: viewsOverTimePipeDataSchema,
});

const downloadsOverTimeDataSchema = z
  .object({
    bucket: z.string(),
    downloads: z.number(),
    downloadActions: z.number(),
  })
  .transform((row) => ({
    bucket: normalizeViewsBucket(row.bucket),
    downloads: row.downloads,
    downloadActions: row.downloadActions,
  }));

export const fetchDocDownloadsOverTime = tinybird.buildPipe({
  pipe: "document_downloads_over_time__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      documentId: z.string().min(1),
      dataroomId: z.string().optional(),
      groupId: z.string().optional(),
      linkId: z.string().optional(),
      versionNumbers: z.array(z.number().int()).optional(),
      verifiedOnly: z.boolean().optional(),
      viewIds: z.array(z.string()).optional(),
      ...range,
      granularity: z.enum(["day", "week", "month"]).optional(),
      timezone: z.string().min(1).optional(),
      limit: z.number().int().min(1).max(2000).optional(),
    })
    .strict(),
  data: downloadsOverTimeDataSchema,
});

export const getVersionDeviceBreakdown = tinybird.buildPipe({
  pipe: "version_device_breakdown__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      documentId: z.string(),
      ...versionScope,
      viewIds: z.array(z.string()).optional(),
      ...range,
    })
    .strict(),
  data: z.object({
    device: z.string(),
    browser: z.string(),
    os: z.string(),
    count: z.number().int().optional(),
  }),
});

export const getViewLinkClicks = tinybird.buildPipe({
  pipe: "view_link_clicks__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      viewId: z.string(),
      linkId: z.string().optional(),
      versionNumber: z.number().int().optional(),
    })
    .strict(),
  data: z.object({
    id: z.string(),
    timestamp: z.string(),
    pageNumber: z.string().optional(),
    versionNumber: z.number().int().optional(),
    href: z.string(),
    redirectUrl: z.string(),
  }),
});

/** Link documents are click-only; this aggregates their external-link opens. */
export const getLinkClickMetrics = tinybird.buildPipe({
  pipe: "link_click_metrics__v1",
  parameters: z
    .object({
      organizationId: z.string().min(1),
      documentId: z.string(),
      linkId: z.string().optional(),
      versionNumbers: versionScope.versionNumbers,
      viewIds: z.array(z.string()).optional(),
      visitorKeys: z.string().optional(),
      ...range,
    })
    .strict(),
  data: z.object({
    totalClicks: z.number(),
    uniqueVisitors: z.number().optional(),
    visitorKeys: z.array(z.string()).optional(),
  }),
});

export const getDataroomDownloads = tinybird.buildPipe({
  pipe: "dataroom_downloads__v1",
  parameters: dataroomScope,
  data: z.object({
    documentId: z.string(),
    downloads: z.number(),
    downloadActions: z.number().default(0),
    lastDownloaded: z.string().nullable().optional(),
  }),
});

export const getDataroomDocPageVisits = tinybird.buildPipe({
  pipe: "dataroom_doc_page_visits__v1",
  parameters: dataroomScope,
  data: z.object({
    documentId: z.string(),
    sumDuration: z.number(),
    views: z.number(),
  }),
});

export const getDataroomDocVideoVisits = tinybird.buildPipe({
  pipe: "dataroom_doc_video_visits__v1",
  parameters: dataroomScope,
  data: z.object({
    documentId: z.string(),
    uniqueDuration: z.number(),
    views: z.number(),
  }),
});

/** Storage-operation audit rows; `metadata` is a JSON string parsed by the caller. */
export const getStorageAuditLogs = tinybird.buildPipe({
  pipe: "storage_audit_logs__v1",
  parameters: z
    .object({
      organizationId: organizationIdSchema,
      start: z.string().optional(),
      end: z.string().optional(),
      limit: z.number().int().min(1).max(1000),
      offset: z.number().int().min(0).max(100_000),
    })
    .strict(),
  data: z.object({
    id: z.string(),
    timestamp: z.string(),
    action: z.string(),
    actorName: z.string(),
    metadata: z
      .string()
      .nullish()
      .transform((value) => value ?? ""),
  }),
});
