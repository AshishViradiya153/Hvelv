import "server-only";

import type { NextRequest } from "next/server";
import { waitUntil } from "@vercel/functions";

import { emitDownloadEvent } from "@/features/analytics/server/downloads/downloadEvent";
import { ANONYMOUS_VIEWER_LABEL } from "@/features/analytics/shared/viewers/viewerFilterParams";
import { resolveRoomSessionViewId } from "@/features/datarooms/server/rooms/roomViews";
import { markViewDownloaded } from "@/features/viewer/server/view/analytics/markViewDownloaded";
import { reportBackgroundFailure } from "@/lib/observability/reportBackgroundFailure";
import { boundedEventTime } from "@/lib/tracking/eventTime";

type DownloadSuccessInput = {
  request: NextRequest;
  viewId: string;
  downloadActionId: string;
  finalDocumentId: string;
  documentName: string | null;
  isRoomLanding: boolean;
  organizationId: string | null;
  dataRoomId: string | null;
  groupId: string | null;
  linkId: string;
  viewerId: string | null;
  viewerName: string | null;
  viewerEmail: string | null;
  dataRoomViewId: string | null;
  isInternal: boolean;
  verified: boolean;
} & {
  eventTime?: number | string | undefined;
  versionNumber: number;
};

/** Writes one canonical download event to both sinks; capture never fails the download. */
export async function recordDownloadSuccess(
  input: DownloadSuccessInput,
): Promise<void> {
  const {
    request,
    viewId,
    downloadActionId,
    eventTime,
    versionNumber,
    finalDocumentId,
    documentName,
    isRoomLanding,
    organizationId,
    dataRoomId,
    groupId,
    linkId,
    viewerId,
    viewerName,
    viewerEmail,
    dataRoomViewId,
    isInternal,
    verified,
  } = input;

  if (!isRoomLanding) {
    await markViewDownloaded(viewId);
  }
  if (!organizationId) return;

  // A dataroom download belongs to the room visit, never to the document view
  // opened from it. Without a room visit there is no valid analytics row.
  let analyticsViewId = viewId;
  if (dataRoomId) {
    analyticsViewId =
      (await resolveRoomSessionViewId({
        viewId,
        dataRoomViewId,
        linkId,
        dataRoomId,
      })) ?? "";
    if (!analyticsViewId) {
      reportBackgroundFailure(
        "download analytics view",
        new Error("No room session view for dataroom download"),
        { organizationId, documentId: finalDocumentId },
      );
      return;
    }
  }

  const occurredAt = new Date(
    Math.min(boundedEventTime(eventTime).getTime(), Date.now()),
  );

  // Analytics must never add latency to the served download; the event writer
  // already swallows its own failures.
  waitUntil(
    emitDownloadEvent({
      organizationId,
      dataroomId: dataRoomId,
      linkId,
      viewId: analyticsViewId,
      groupId,
      documentIds: [finalDocumentId],
      documentNames: { [finalDocumentId]: documentName },
      downloadType: "SINGLE_DOCUMENT",
      versionNumbersByDocument: { [finalDocumentId]: versionNumber },
      viewerId,
      viewerName,
      viewerEmail,
      actorId: viewerId || "anonymous",
      actorName: viewerName || viewerEmail || ANONYMOUS_VIEWER_LABEL,
      actorType: "VIEWER",
      verified,
      isInternal,
      channel: dataRoomId ? "dataroom" : "document_link",
      occurredAt,
      idempotencyKey: downloadActionId,
      request,
    }).catch((error: unknown) => {
      reportBackgroundFailure("download event", error, {
        organizationId,
        documentId: finalDocumentId,
      });
    }),
  );
}
