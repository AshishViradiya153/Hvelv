import { z } from "zod";

import type {
  DownloadEventActorType,
  DownloadEventDownloadType,
  DownloadEventPayload,
  DownloadEventPhase,
} from "@/features/analytics/shared/downloads/downloadEventTypes";

const DOWNLOAD_TYPES = [
  "SINGLE_DOCUMENT",
  "FOLDER",
  "MULTIPLE_DOCUMENTS",
] as const satisfies readonly DownloadEventDownloadType[];

const DOWNLOAD_ACTOR_TYPES = [
  "VIEWER",
  "USER",
  "API",
  "SYSTEM",
] as const satisfies readonly DownloadEventActorType[];

const DOWNLOAD_PHASES = [
  "started",
  "completed",
] as const satisfies readonly DownloadEventPhase[];

export const downloadEventSchema = z.object({
  id: z.string().min(1),
  timestamp: z.string(),
  organizationId: z.string().min(1),
  dataroomId: z.string().default(""),
  linkId: z.string().default(""),
  groupId: z.string().default(""),
  dataRoomViewId: z.string().min(1),
  viewerId: z.string().default(""),
  verified: z.number().int().min(0).max(1),
  actorType: z.enum(DOWNLOAD_ACTOR_TYPES),
  downloadActionId: z.string().min(1),
  // 0 is the fallback when an event has no version metadata; the download is
  // still recorded rather than dropped.
  versionNumber: z.number().int().min(0),
  downloadType: z.enum(DOWNLOAD_TYPES),
  documentId: z.string().min(1),
  folderId: z.string().default(""),
  phase: z.enum(DOWNLOAD_PHASES).default("completed"),
  channel: z.string().default(""),
});

export type DownloadEventRow = z.infer<typeof downloadEventSchema>;

export interface DownloadAnalyticsOptions {
  downloadActionId: string;
  dataroomId: string;
  organizationId: string;
  versionNumbersByDocument?: Record<string, number> | undefined;
  linkId?: string | null | undefined;
  groupId?: string | null | undefined;
  viewerId?: string | null | undefined;
  verified?: boolean | undefined;
  isInternal?: boolean | undefined;
  actorType: "VIEWER";
  downloadType: DownloadEventDownloadType;
  documentIds: string[];
  folderId?: string | null | undefined;
  dataRoomViewId?: string | null | undefined;
}

export function buildDownloadRowsFromEvent(
  payload: DownloadEventPayload,
  eventId: string,
): DownloadEventRow[] {
  if (payload.actorType !== "VIEWER" || payload.isInternal) return [];
  if (payload.documentIds.length === 0) return [];
  if (!payload.viewId) {
    throw new Error(`Missing viewId for viewer download`);
  }

  const versionFor = (documentId: string): number => {
    const versionNumber = payload.versionNumbersByDocument[documentId];
    return typeof versionNumber === "number" &&
      Number.isInteger(versionNumber) &&
      versionNumber > 0
      ? versionNumber
      : 0;
  };

  return payload.documentIds.map((documentId) => ({
    id: `${eventId}:${documentId}`,
    timestamp: payload.occurredAt,
    organizationId: payload.organizationId,
    dataroomId: payload.dataroomId ?? "",
    linkId: payload.linkId ?? "",
    groupId: payload.groupId ?? "",
    dataRoomViewId: payload.viewId ?? "",
    viewerId: payload.viewerId ?? "",
    verified: payload.verified ? 1 : 0,
    actorType: "VIEWER",
    downloadActionId: eventId,
    versionNumber: versionFor(documentId),
    downloadType: payload.downloadType,
    documentId,
    folderId: payload.folderId ?? "",
    phase: payload.phase,
    channel: payload.channel,
  }));
}

export function downloadTypeFromScope(
  scopeType: string | null | undefined,
): DownloadEventDownloadType | null {
  switch (scopeType) {
    case "DATAROOM_FOLDER":
      return "FOLDER";
    case "DATAROOM":
    case "LIBRARY_FOLDER":
      return "MULTIPLE_DOCUMENTS";
    case "SINGLE":
      return "SINGLE_DOCUMENT";
    case null:
    case undefined:
    default:
      return null;
  }
}
