/** Write-side metadata: known keys typed; extras ride the index signature. */
export interface AuditMetadata {
  operationId?: string | null | undefined;
  requestId?: string | undefined;
  actorEmail?: string | undefined;
  auditLabel?: string | undefined;
  documentIds?: string[] | undefined;
  viewId?: string | null | undefined;
  dataRoomViewId?: string | null | undefined;
  source?: string | undefined;
  device?: string | undefined;
  os?: string | undefined;
  city?: string | undefined;
  country?: string | undefined;
  browser?: string | undefined;
  isInternal?: boolean | undefined;
  [key: string]: unknown;
}

/** String-valued known keys readers may pull with metaString. */
export type AuditMetadataStringKey =
  | "operationId"
  | "requestId"
  | "actorEmail"
  | "auditLabel"
  | "source"
  | "device"
  | "os"
  | "city"
  | "country"
  | "browser"
  | "name"
  | "dataroomName"
  | "email"
  | "contentType"
  | "jobId"
  | "answerStatus"
  | "change"
  | "decision"
  | "documentName"
  | "folderName"
  | "format"
  | "mode"
  | "parentFolderName"
  | "peerDataRoomName"
  | "previousDocumentName"
  | "previousFolderName"
  | "previousName"
  | "previousParentFolderName"
  | "sourceDataRoomName"
  | "targetFolderName"
  | "targetParentFolderName"
  | "title"
  | "direction"
  | "linkName"
  | "previous"
  | "current"
  | "actionType";

/** JSON metadata is untrusted shape: read fields typeof-narrowed, never cast. */
export function metaString(
  metadata: Readonly<Record<string, unknown>> | null | undefined,
  key: AuditMetadataStringKey,
): string | undefined {
  const value = metadata?.[key];
  return typeof value === "string" ? value : undefined;
}

export function metaNumber(
  metadata: Readonly<Record<string, unknown>> | null | undefined,
  key: string,
): number | undefined {
  const value = metadata?.[key];
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

export function metaBoolean(
  metadata: Readonly<Record<string, unknown>> | null | undefined,
  key: string,
): boolean | undefined {
  const value = metadata?.[key];
  return typeof value === "boolean" ? value : undefined;
}

export function metaStringArray(
  metadata: Readonly<Record<string, unknown>> | null | undefined,
  key: string,
): string[] | undefined {
  const value = metadata?.[key];
  if (!Array.isArray(value)) return undefined;
  return value.filter((item): item is string => typeof item === "string");
}

export function downloadDocumentIds(
  metadata: Readonly<Record<string, unknown>> | null | undefined,
): string[] | undefined {
  return metaStringArray(metadata, "documentIds");
}
