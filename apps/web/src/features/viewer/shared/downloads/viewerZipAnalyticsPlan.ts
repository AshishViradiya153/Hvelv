import {
  downloadTypeFromScope,
  type DownloadAnalyticsOptions,
} from "@/lib/tinybird/downloadRows";

export type ZipAnalyticsInput = {
  requesterType: string | null;
  downloadActionId: string;
  organizationId: string;
  dataroomId: string | null;
  linkId: string | null;
  viewId: string | null;
  scopeType: string | null;
  scopeId: string | null;
  documentIds: string[];
  groupId?: string | null | undefined;
  viewerId?: string | null | undefined;
  verified?: boolean | undefined;
  isInternal?: boolean | undefined;
  dataRoomViewId?: string | null | undefined;
  versionNumbersByDocument?: Record<string, number> | undefined;
};

/** Pure plan for a viewer ZIP download event; DB I/O stays in the caller. */
export function planViewerZipAnalytics(
  input: ZipAnalyticsInput,
): DownloadAnalyticsOptions | null {
  if (input.requesterType !== "VIEWER" || !input.dataroomId) return null;

  const downloadType = downloadTypeFromScope(input.scopeType);
  if (!downloadType) return null;

  const viewId = input.viewId;
  if (!viewId) return null;

  const documentIds = [
    ...new Set(input.documentIds.filter((id): id is string => Boolean(id))),
  ];
  if (documentIds.length === 0) return null;

  return {
    downloadActionId: input.downloadActionId,
    dataroomId: input.dataroomId,
    organizationId: input.organizationId,
    linkId: input.linkId,
    groupId: input.groupId ?? null,
    viewerId: input.viewerId ?? null,
    verified: input.verified ?? false,
    // Analytics rows are suppressed for internal viewers downstream; the
    // audit row must still be written.
    isInternal: input.isInternal === true,
    actorType: "VIEWER",
    downloadType,
    documentIds,
    folderId: downloadType === "FOLDER" ? input.scopeId : null,
    dataRoomViewId: input.dataRoomViewId ?? viewId,
    versionNumbersByDocument: input.versionNumbersByDocument,
  };
}

/** Latest known version per document from manifest items (0/absent skipped). */
export function manifestVersions(
  items: readonly {
    documentId: string;
    versionNumber?: number | undefined;
  }[],
): Record<string, number> {
  const byDocument: Record<string, number> = {};
  for (const item of items) {
    if (typeof item.versionNumber === "number" && item.versionNumber > 0) {
      byDocument[item.documentId] = item.versionNumber;
    }
  }
  return byDocument;
}
