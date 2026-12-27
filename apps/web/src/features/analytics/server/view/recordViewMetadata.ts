import "server-only";

import { headers } from "next/headers";

import { db } from "@hvelv/db";

import { newId } from "@/features/auth/server";
import { groupAccessStillValid, isRoomSession } from "@/features/viewer/server";
import { recordPageView as sendPageView } from "@/lib/tinybird/recordPageView";
import { formatDateForTinybird } from "@/lib/utils/text/format";

import { buildAnalyticsEnv } from "./analyticsEnv";

export type ViewMetadataInput = {
  viewId: string;
  linkId: string;
  documentId?: string | null | undefined;
  viewerId?: string | null | undefined;
  dataroomId?: string | null | undefined;
  versionNumber?: number | undefined;
  headersList?: Headers | undefined;
};

export async function recordViewMetadata(input: ViewMetadataInput) {
  try {
    const { viewId, linkId } = input;
    const view = await db.query.View.findFirst({
      where: { id: viewId },
      columns: {
        id: true,
        linkId: true,
        documentId: true,
        dataRoomId: true,
        isDownloadOnly: true,
        viewType: true,
        organizationId: true,
        viewerId: true,
      },
    });

    if (!view) {
      console.warn(`View not found: ${viewId}`);
      return { success: false, error: "View not found" };
    }

    // The view belongs to one link; a mismatched pair would write into
    // another link's analytics.
    if (view.linkId !== linkId) {
      console.warn(
        `View ${viewId} does not belong to link ${linkId}; skipping metadata`,
      );
      return { success: false, error: "View does not match link" };
    }

    // No page-duration events for download-only / room / collect sessions.
    const isMetadataOnly = view.isDownloadOnly || isRoomSession(view);

    if (!isMetadataOnly) {
      console.warn(
        `View ${viewId} tracks time-based analytics, skipping metadata-only tracking`,
      );
      return { success: false, error: "View tracks time-based analytics" };
    }

    const link = await db.query.Link.findFirst({
      where: { id: linkId },
      columns: {
        id: true,
        organizationId: true,
        documentId: true,
        dataRoomId: true,
        groupId: true,
        isActive: true,
        isArchived: true,
        expiresAt: true,
        domainId: true,
        audienceType: true,
      },
      with: {
        Domain: { columns: { archived: true, verified: true } },
        dataRoom: { columns: { isArchived: true } },
      },
    });

    if (!link) {
      console.warn(`Invalid linkId in view metadata tracking: ${linkId}`);
      return { success: false, error: "Invalid link" };
    }
    // Liveness recheck at ingest (mirrors resolveAnalyticsCtx): a domain
    // lapse, room archive, or group removal between the caller's guard
    // and this waitUntil must not ingest metadata.
    if (
      !link.isActive ||
      link.isArchived ||
      (link.expiresAt && link.expiresAt < new Date()) ||
      (link.domainId &&
        (!link.Domain || link.Domain.archived || !link.Domain.verified)) ||
      (link.dataRoomId && (!link.dataRoom || link.dataRoom.isArchived)) ||
      (link.audienceType === "GROUP" &&
        !(await groupAccessStillValid({
          audienceType: link.audienceType,
          groupId: link.groupId,
          viewerId: view.viewerId,
          organizationId: link.organizationId,
        })))
    ) {
      return { success: false, error: "Link unavailable" };
    }

    const finalOrganizationId = view.organizationId;
    const finalDocumentId = view.documentId ?? input.documentId ?? null;
    const finalDataroomId = view.dataRoomId ?? input.dataroomId ?? null;

    const pageViewId = newId("view");
    let headersList: Headers;
    if (input.headersList) {
      headersList = input.headersList;
    } else {
      try {
        headersList = await headers();
      } catch {
        headersList = new Headers();
      }
    }
    const viewMetadataEvent = {
      id: pageViewId,
      linkId,
      documentId: finalDocumentId || link.documentId || null,
      viewId,
      viewerId: input.viewerId ?? null,
      dataroomId: finalDataroomId || link.dataRoomId || null,
      groupId: link.groupId ?? "",
      organizationId: finalOrganizationId,
      // Matches the Int32 page_views column, whatever the caller passed.
      versionNumber: Math.min(
        Math.max(input.versionNumber ?? 1, 1),
        2_147_483_647,
      ),
      time: formatDateForTinybird(new Date()),
      duration: 0,
      pageNumber: "no-time",
      ...buildAnalyticsEnv(headersList),
    };

    // Awaited (callers register waitUntil on this promise): a nested
    // waitUntil could be dropped after the response, and success must
    // reflect actual Tinybird acceptance.
    await sendPageView(viewMetadataEvent);

    return { success: true, message: "View metadata recorded", id: pageViewId };
  } catch (error) {
    console.error("Failed to record view metadata:", error);
    return { success: false, error: "Failed to record view metadata" };
  }
}
