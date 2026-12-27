import "server-only";

import { waitUntil } from "@vercel/functions";

import { db } from "@hvelv/db";

import { emitDownloadEvent } from "@/features/analytics/server";
import { resolveRoomSessionViewId } from "@/features/datarooms/server";
import {
  loadDownloadManifest,
  type DownloadRow,
} from "@/features/viewer/server/downloads/request/canAccessDownload";
import { markViewDownloaded } from "@/features/viewer/server/view/analytics/markViewDownloaded";
import {
  manifestVersions,
  planViewerZipAnalytics,
} from "@/features/viewer/shared/downloads/viewerZipAnalyticsPlan";
import { isVerifiedVisit } from "@/lib/db/viewScope";
import { reportBackgroundFailure } from "@/lib/observability/reportBackgroundFailure";
import { boundedEventTime } from "@/lib/tracking/eventTime";

/** Fires on viewer zip/folder URL mint (DOWNLOAD_DOWNLOADED), not queue, so
 * cancelled/failed jobs never count. Internal org members → audit only. */
export async function recordZipDownload(args: {
  row: DownloadRow;
  sessionViewId: string;
  downloadActionId?: string | undefined;
  eventTime?: number | undefined;
  request?: Request | undefined;
}): Promise<void> {
  const { row, sessionViewId, downloadActionId, eventTime, request } = args;
  const viewId = row.viewId ?? sessionViewId;

  const [manifest, view] = await Promise.all([
    loadDownloadManifest(row.id, row.organizationId),
    viewId
      ? db.query.View.findFirst({
          columns: {
            id: true,
            viewerId: true,
            viewerName: true,
            viewerEmail: true,
            verified: true,
            groupId: true,
            dataRoomViewId: true,
          },
          where: { id: viewId },
          with: {
            Viewer: { columns: { isInternal: true, verified: true } },
            Link: { columns: { groupId: true } },
          },
        })
      : Promise.resolve(null),
  ]);

  // ZIPs from a room are attributed to the room visit, never to a document view.
  const analyticsViewId = row.dataroomId
    ? await resolveRoomSessionViewId({
        viewId,
        dataRoomViewId: view?.dataRoomViewId,
        linkId: row.linkId ?? "",
        dataRoomId: row.dataroomId,
      })
    : viewId;

  if (row.dataroomId && !analyticsViewId) {
    // Do not drop a served download silently from both sinks.
    reportBackgroundFailure(
      "viewer zip analytics: room session view unresolved",
      new Error("Room session view not found"),
      { organizationId: row.organizationId, jobId: row.id },
    );
    return;
  }

  const items = manifest?.items ?? [];

  // downloadedAt is the source of truth: write it before best-effort analytics enrichment.
  if (viewId && row.requesterType === "VIEWER") {
    await markViewDownloaded(viewId);
  }

  const versionNumbersByDocument = manifestVersions(items);

  const plan = planViewerZipAnalytics({
    requesterType: row.requesterType,
    downloadActionId: downloadActionId ?? row.id,
    organizationId: row.organizationId,
    dataroomId: row.dataroomId,
    linkId: row.linkId,
    viewId: analyticsViewId,
    scopeType: row.scopeType,
    scopeId: row.scopeId,
    documentIds: items.map((item) => item.documentId).filter(Boolean),
    versionNumbersByDocument,
    groupId: view?.groupId ?? view?.Link?.groupId ?? null,
    viewerId: view?.viewerId ?? null,
    verified: isVerifiedVisit(view),
    isInternal: view?.Viewer?.isInternal === true,
    dataRoomViewId: view?.dataRoomViewId,
  });

  if (!plan) return;

  // Analytics must not add latency to the served download.
  waitUntil(
    emitDownloadEvent({
      organizationId: plan.organizationId,
      dataroomId: plan.dataroomId,
      linkId: plan.linkId,
      viewId: analyticsViewId,
      groupId: plan.groupId,
      documentIds: plan.documentIds,
      folderId: plan.folderId,
      downloadType: plan.downloadType,
      versionNumbersByDocument: plan.versionNumbersByDocument,
      viewerId: plan.viewerId,
      viewerName: view?.viewerName ?? null,
      viewerEmail: isVerifiedVisit(view) ? (view?.viewerEmail ?? null) : null,
      actorId: plan.viewerId ?? viewId,
      actorType: "VIEWER",
      verified: plan.verified,
      isInternal: plan.isInternal,
      channel: "zip",
      jobId: row.id,
      occurredAt: new Date(
        Math.min(boundedEventTime(eventTime).getTime(), Date.now()),
      ),
      idempotencyKey: plan.downloadActionId,
      ...(request ? { request } : {}),
    }),
  );
}
