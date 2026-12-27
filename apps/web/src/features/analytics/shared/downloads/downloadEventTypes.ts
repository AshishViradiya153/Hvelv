export type DownloadEventChannel =
  "dataroom" | "document_link" | "zip" | "library" | "api";

export type DownloadEventPhase = "started" | "completed";

export type DownloadEventActorType = "VIEWER" | "USER" | "API" | "SYSTEM";

export type DownloadEventDownloadType =
  "SINGLE_DOCUMENT" | "FOLDER" | "MULTIPLE_DOCUMENTS";

export interface DownloadEventPayload {
  organizationId: string;
  dataroomId: string | null;
  linkId: string | null;
  viewId: string | null;
  groupId: string | null;
  documentIds: string[];
  documentNames: Record<string, string>;
  folderId: string | null;
  downloadType: DownloadEventDownloadType;
  versionNumbersByDocument: Record<string, number>;
  viewerId: string | null;
  viewerName: string | null;
  viewerEmail: string | null;
  actorId: string;
  actorName: string;
  actorType: DownloadEventActorType;
  verified: boolean;
  isInternal: boolean;
  channel: DownloadEventChannel;
  phase: DownloadEventPhase;
  occurredAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  jobId: string | null;
}
