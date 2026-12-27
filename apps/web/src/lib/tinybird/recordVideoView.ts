import { z } from "zod";

import { tinybird } from "@/lib/tinybird/client";
import { emptyString } from "@/lib/tinybird/emptyString";
import { viewerEventEnvShape } from "@/lib/tinybird/viewerEventSchema";
import { VIDEO_EVENT_TYPES } from "@/lib/tracking/videoEventTypes";

export const videoViewEventSchema = z.object({
  id: z.string(),
  linkId: z.string(),
  documentId: emptyString,
  viewId: z.string(),
  viewerId: emptyString,
  dataroomId: emptyString,
  groupId: z.string().optional().default(""),
  organizationId: z.string().min(1),
  versionNumber: z.number().int().min(1).max(2147483647).optional().default(1),
  time: z.string(),
  eventType: z.enum(VIDEO_EVENT_TYPES),
  startTime: z.number().int().min(0).max(2147483647),
  endTime: z.number().int().min(0).max(2147483647),
  playbackRate: z.number().int().min(0).max(32767),
  volume: z.number().int().min(0).max(100), // Stored as 0-100 instead of 0.0-1.0
  isMuted: z
    .union([z.boolean(), z.number().int().min(0).max(1)])
    .transform((value) =>
      typeof value === "boolean" ? (value ? 1 : 0) : value,
    ),
  isFocused: z
    .union([z.boolean(), z.number().int().min(0).max(1)])
    .transform((value) =>
      typeof value === "boolean" ? (value ? 1 : 0) : value,
    ),
  isFullscreen: z
    .union([z.boolean(), z.number().int().min(0).max(1)])
    .transform((value) =>
      typeof value === "boolean" ? (value ? 1 : 0) : value,
    ),
  ...viewerEventEnvShape,
  ipAddress: z.string().optional().default(""),
});

export const recordVideoView = tinybird.buildIngestEndpoint({
  datasource: "video_views__v1",
  event: videoViewEventSchema,
});
