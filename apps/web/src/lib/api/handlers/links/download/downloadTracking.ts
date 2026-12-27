import "server-only";

import type { NextRequest } from "next/server";
import { waitUntil } from "@vercel/functions";

import { db } from "@hvelv/db";

import { isPersonalOnlyDocument } from "@/features/content/server/nodes/service/helpers/libraryPlacement";
import { emit } from "@/features/notifications/server/emitters/run";
import { notifyDocumentDownloaded } from "@/features/notifications/server/emitters/shared/views";
import { isVerifiedVisit } from "@/lib/db/viewScope";
import { boundedEventTime } from "@/lib/tracking/eventTime";
import { emitWebhook } from "@/lib/webhooks/emit";
import { emitDocDownload } from "@/lib/webhooks/emitOperations";

import { recordDownloadSuccess } from "./recordDownloadSuccess";

type DownloadViewRef = {
  organizationId: string;
  dataRoomId: string | null;
  dataRoomViewId: string | null;
  viewerId: string | null;
  viewerName: string | null;
  viewerEmail: string | null;
  verified: boolean;
  Viewer: { isInternal: boolean; verified: boolean } | null;
};

type DownloadLinkRef = {
  id: string;
  linkType: string;
  name: string | null;
  groupId: string | null;
};

type DownloadDocumentRef = {
  id: string;
  name: string | null;
  organizationId: string;
};

export type DownloadTrackingContext = {
  request: NextRequest;
  viewId: string;
  downloadActionId: string;
  eventTime?: number | string | undefined;
  versionNumber: number;
  finalDocumentId: string;
  isRoomLanding: boolean;
  view: DownloadViewRef;
  link: DownloadLinkRef;
  document: DownloadDocumentRef;
};

/** Fire-and-forget notification plus the canonical download event. */
export function trackDownloadSuccess(
  ctx: DownloadTrackingContext,
): Promise<void> {
  const {
    request,
    viewId,
    downloadActionId,
    eventTime,
    versionNumber,
    finalDocumentId,
    isRoomLanding,
    view,
    link,
    document,
  } = ctx;
  waitUntil(
    emit("document:downloaded", () =>
      notifyDocumentDownloaded({
        linkId: link.id,
        organizationId: view.organizationId,
        linkName: link.name || "Untitled Link",
        viewerEmail: isVerifiedVisit(view) ? view.viewerEmail : null,
        viewerName: view.viewerName,
        viewerId: view.viewerId,
        documentId: finalDocumentId,
        dataRoomId: view.dataRoomId ?? null,
        // Client clocks are untrusted: dedupe on a bounded time, never a raw one.
        viewedAt:
          eventTime !== undefined ? boundedEventTime(eventTime) : undefined,
      }),
    ),
  );
  return recordDownloadSuccess({
    request,
    viewId,
    downloadActionId,
    eventTime,
    versionNumber,
    finalDocumentId,
    documentName: document.name,
    isRoomLanding,
    organizationId: view.organizationId,
    dataRoomId: view.dataRoomId,
    groupId: link.groupId,
    linkId: link.id,
    viewerId: isVerifiedVisit(view) ? view.viewerId : null,
    viewerName: view.viewerName,
    viewerEmail: isVerifiedVisit(view) ? view.viewerEmail : null,
    dataRoomViewId: view.dataRoomViewId,
    isInternal: view.Viewer?.isInternal === true,
    verified: isVerifiedVisit(view),
  });
}

/** link.downloaded and document.downloaded webhooks; personal files never leave the org. */
export function queueDocDownloadedWebhook(ctx: DownloadTrackingContext): void {
  const { downloadActionId, view, link, document } = ctx;
  const viewer = {
    id: view.viewerId ?? null,
    email: isVerifiedVisit(view) ? (view.viewerEmail ?? null) : null,
    name: view.viewerName ?? null,
  };
  waitUntil(
    (async () => {
      if (
        await isPersonalOnlyDocument(db, document.organizationId, document.id)
      ) {
        return;
      }
      await emitWebhook({
        tx: db,
        organizationId: document.organizationId,
        operation: { object: "link", action: "downloaded" },
        // One event per download action: retries dedupe instead of duplicating.
        eventIdSeed: `link-downloaded:${downloadActionId}`,
        record: {
          organization_id: document.organizationId,
          link: { id: link.id, link_type: link.linkType },
          viewer,
          document: { id: document.id, name: document.name },
        },
      }).catch((error: unknown) => {
        console.error("Failed to emit link download:", error);
      });
    })(),
  );
  waitUntil(
    emitDocDownload({
      tx: db,
      organizationId: document.organizationId,
      document: { id: document.id, name: document.name },
      link: { id: link.id, link_type: link.linkType },
      viewer,
      dataroom: view.dataRoomId ? { id: view.dataRoomId } : undefined,
    }).catch((error: unknown) => {
      console.error("Failed to emit document download:", error);
    }),
  );
}
