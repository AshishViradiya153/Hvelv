"use server";

import { cookies, headers } from "next/headers";
import { z } from "zod";

import { db } from "@hvelv/db";
import { getDomainWithoutWWW } from "@hvelv/shared/lib/domain";

import { buildAnalyticsEnv } from "@/features/analytics/server/view/analyticsEnv";
import { ANONYMOUS_VIEWER_LABEL } from "@/features/analytics/shared/viewers/viewerFilterParams";
import { newId } from "@/features/auth/shared/utils/authUtils";
import {
  loadLinkPolicy,
  policyHash,
  viewerLinkAllowed,
} from "@/features/viewer/server/session/resolveSession";
import {
  analyticsProofCookieName,
  verifyAnalyticsProof,
} from "@/features/viewer/server/utils/tracking/analyticsProof";
import { assertViewDocAccess } from "@/features/viewer/server/view/auth/gate/viewDocumentAccess";
import { ApiError } from "@/lib/api/errors";
import { enforceRateLimit } from "@/lib/api/rateLimit";
import { isEffectiveDownloadOnly } from "@/lib/constants/fileTypes";
import { recordAuditLog } from "@/lib/tinybird/recordAuditLog";
import {
  recordLinkClick as sendLinkClick,
  type LinkClickEvent,
} from "@/lib/tinybird/recordLinkClick";
import {
  recordPageView as sendPageView,
  type PageViewEvent,
} from "@/lib/tinybird/recordPageView";
import {
  recordVideoView as sendVideoView,
  videoViewEventSchema,
} from "@/lib/tinybird/recordVideoView";
import {
  linkClickSchema,
  pageViewSchema,
  roomDocClickSchema,
  videoViewSchema,
} from "@/lib/tracking/analyticsEventSchemas";
import { boundedEventTime } from "@/lib/tracking/eventTime";
import type { JsonObject } from "@/lib/types/jsonValue";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";
import { formatDateForTinybird } from "@/lib/utils/text/format";
import { firstZodMessage } from "@/lib/validation/zodUserErrors";

/** A version must fit the Int32 datasource column, whatever the proof says. */
const MAX_VERSION_32 = 2_147_483_647;

/** Hydrated analytics context for a verified proof (first event hits DB, later reuse). */
type AnalyticsCtx = {
  linkId: string;
  organizationId: string;
  documentId: string | null;
  dataRoomId: string | null;
  viewerId: string | null;
  groupId: string | null;
  versionNumber?: number | undefined;
  /** View creation time; anchors client event times (anti-backdating). */
  viewCreatedAt?: Date | null | undefined;
};

/** Analytics ctx for writes; requires verified proof. */
async function resolveAnalyticsCtx(input: {
  linkId: string;
  viewId: string | null;
  documentId?: string | null | undefined;
  dataroomId?: string | null | undefined;
  /** SSR-supplied proof; verified like the cookie. */
  proof?: string | null | undefined;
}): Promise<AnalyticsCtx | null> {
  const { linkId, viewId } = input;
  if (!viewId) return null;

  let verifiedPayload: ReturnType<typeof verifyAnalyticsProof> | null = null;

  try {
    const cookieStore = await cookies();
    const candidates = [
      input.proof?.trim(),
      cookieStore.get(analyticsProofCookieName(linkId))?.value,
    ];

    for (const token of candidates) {
      if (!token) continue;
      const result = verifyAnalyticsProof(token);
      if (
        result.ok &&
        result.payload.linkId === linkId &&
        result.payload.viewId === viewId
      ) {
        verifiedPayload = result;
        break;
      }
    }
  } catch {
    return null;
  }

  if (!verifiedPayload) {
    return null;
  }

  const payload = verifiedPayload.payload;

  // The proof dies with the policy it was minted under (rotation/tightening/audience move revokes
  // analytics writes). Hashless proofs are rejected at verify time, so the hash is always present.
  const currentPolicy = await loadLinkPolicy(
    linkId,
    payload.organizationId ?? undefined,
  );
  if (!currentPolicy) {
    return null;
  }
  if (!secureEqual(payload.policyHash, policyHash(currentPolicy))) {
    return null;
  }

  let organizationId = payload.organizationId ?? null;
  let documentId = payload.documentId ?? null;
  let dataRoomId = payload.dataroomId ?? null;
  let viewerId = payload.viewerId ?? null;
  let groupId = payload.groupId ?? null;
  let documentFromClient = false;
  let viewCreatedAt: Date | null = null;
  let hydratedLink: Awaited<ReturnType<typeof loadLinkRow>> = undefined;

  async function loadLinkRow() {
    return db.query.Link.findFirst({
      where: { id: linkId },
      columns: {
        id: true,
        organizationId: true,
        documentId: true,
        dataRoomId: true,
        groupId: true,
        linkType: true,
        audienceType: true,
        allowDownload: true,
        isActive: true,
        isArchived: true,
        expiresAt: true,
        domainId: true,
      },
      with: {
        Domain: { columns: { archived: true, verified: true } },
        dataRoom: { columns: { isArchived: true } },
      },
    });
  }

  if (!documentId || !organizationId) {
    const [link, view] = await Promise.all([
      loadLinkRow(),
      db.query.View.findFirst({
        where: { id: viewId },
        columns: {
          id: true,
          linkId: true,
          documentId: true,
          dataRoomId: true,
          viewerId: true,
          viewedAt: true,
        },
      }),
    ]);

    if (!link) return null;
    hydratedLink = link;
    if (!view) return null;
    if (view.linkId !== null && view.linkId !== linkId) return null;

    if (
      input.documentId &&
      view.documentId &&
      view.documentId !== input.documentId
    ) {
      return null;
    }
    if (
      input.dataroomId &&
      view.dataRoomId &&
      view.dataRoomId !== input.dataroomId
    ) {
      return null;
    }

    organizationId = organizationId ?? link.organizationId;
    const serverDocumentId =
      documentId ?? view.documentId ?? link.documentId ?? null;
    documentFromClient = !serverDocumentId && Boolean(input.documentId);
    documentId = serverDocumentId ?? (input.documentId || null);
    dataRoomId =
      dataRoomId ??
      view.dataRoomId ??
      link.dataRoomId ??
      (input.dataroomId || null);
    viewerId = viewerId ?? view.viewerId ?? null;
    groupId = groupId ?? link.groupId ?? null;
    viewCreatedAt = view.viewedAt;
  } else if (input.documentId && documentId !== input.documentId) {
    return null;
  } else if (
    input.dataroomId &&
    dataRoomId &&
    dataRoomId !== input.dataroomId
  ) {
    return null;
  }

  // Every analytics read is tenant-scoped; an event with no org is unreadable.
  if (!organizationId) return null;
  // A room/collect proof carries no documentId. Never trust a client-supplied
  // one unless the document is actually placed in the proof's room.
  if (documentFromClient && !dataRoomId) return null;
  // Recheck link liveness for EVERY verified proof (policyHash excludes isActive/isArchived/expiry/
  // group membership): a revoked viewer must not keep injecting events for the proof's remaining TTL.
  const linkRow = hydratedLink ?? (await loadLinkRow());
  if (!linkRow) return null;
  if (
    !(await viewerLinkAllowed(
      {
        ...linkRow,
        domain: linkRow.Domain,
        dataRoom: linkRow.dataRoom,
      },
      viewerId,
    ))
  ) {
    return null;
  }
  if (documentId) {
    const doc = await db.query.document.findFirst({
      columns: {
        downloadOnly: true,
        type: true,
        contentType: true,
        fileSize: true,
        sourceLinkId: true,
        uploadedByViewerId: true,
      },
      where: { id: documentId, organizationId },
    });
    if (!doc) return null;
    try {
      await assertViewDocAccess({
        link: {
          id: linkRow.id,
          organizationId: linkRow.organizationId,
          linkType: linkRow.linkType,
          documentId: linkRow.documentId,
          dataRoomId: linkRow.dataRoomId,
          groupId: linkRow.groupId,
          audienceType: linkRow.audienceType,
          allowDownload: linkRow.allowDownload,
        },
        documentId,
        isPreview: false,
        downloadOnly: isEffectiveDownloadOnly({
          downloadOnly: doc.downloadOnly,
          type: doc.type,
          contentType: doc.contentType,
          fileSize: doc.fileSize,
        }),
        sourceLinkId: doc.sourceLinkId,
        uploadedByViewerId: doc.uploadedByViewerId,
        viewerId,
      });
    } catch {
      return null;
    }
  }

  // Proof-complete branch: anchor client times to the view's creation.
  if (!viewCreatedAt) {
    const viewRow = await db.query.View.findFirst({
      columns: { viewedAt: true },
      where: { id: viewId },
    });
    viewCreatedAt = viewRow?.viewedAt ?? null;
  }

  return {
    linkId,
    organizationId,
    documentId,
    dataRoomId,
    viewerId,
    groupId,
    versionNumber: payload.versionNumber,
    viewCreatedAt,
  };
}

export async function recordPageView(data: JsonObject) {
  try {
    const validationResult = pageViewSchema.safeParse(data);
    if (!validationResult.success) {
      console.error(
        "Invalid page view data:",
        firstZodMessage(validationResult.error),
      );
      return { success: false, error: "Invalid page view data" };
    }

    const {
      eventId,
      linkId,
      documentId,
      viewId,
      dataroomId,
      versionNumber,
      time,
      duration,
      pageNumber,
      isPreview,
      proof,
    } = validationResult.data;

    if (isPreview) {
      return { success: true, message: "Preview view not tracked" };
    }

    const context = await resolveAnalyticsCtx({
      linkId,
      viewId,
      documentId,
      dataroomId,
      proof,
    });

    if (!context) {
      console.warn(`Invalid linkId in analytics: ${linkId}`);
      return { success: false, error: "Invalid link" };
    }

    // Public server actions are callable directly, not only via the rate-limited
    // route. Bound one proven view before touching Tinybird.
    await enforceRateLimit({
      namespace: "public",
      bucket: "page-view",
      identifier: viewId,
      limit: 600,
      windowSeconds: 60,
    });

    // Prefer proof/cache/DB ids over client-supplied ones.
    const finalOrganizationId = context.organizationId;
    const finalDocumentId = context.documentId;
    const finalDataroomId = context.dataRoomId;
    const finalViewerId = context.viewerId ?? null;
    const finalVersionNumber = Math.min(
      Math.max(context.versionNumber ?? versionNumber ?? 1, 1),
      MAX_VERSION_32,
    );

    const pageViewId = eventId ?? newId("view");
    const pageViewEvent = {
      id: pageViewId,
      linkId,
      documentId: finalDocumentId,
      viewId,
      viewerId: finalViewerId,
      dataroomId: finalDataroomId,
      groupId: context.groupId ?? "",
      organizationId: finalOrganizationId,
      versionNumber: finalVersionNumber,
      time: formatDateForTinybird(
        boundedEventTime(time, Date.now(), context.viewCreatedAt?.getTime()),
      ),
      duration,
      pageNumber: pageNumber.toString(),
      ...buildAnalyticsEnv(await headers()),
    } satisfies PageViewEvent;

    // Awaited (not waitUntil): a Tinybird outage must surface as a
    // transient failure so the client's retry queue keeps the event,
    // instead of acking success and losing it silently.
    await sendPageView(pageViewEvent);

    return { success: true, message: "Page view recorded", id: pageViewId };
  } catch (error) {
    if (error instanceof ApiError && error.code === "rate_limit_exceeded") {
      throw error;
    }
    console.error("Failed to record page view:", error);
    return {
      success: false,
      error: "Failed to record page view",
      transient: true,
    };
  }
}

/** Record a link click; geo/UA come from the view via viewId. */
export async function recordLinkClick(data: z.infer<typeof linkClickSchema>) {
  try {
    const validationResult = linkClickSchema.safeParse(data);
    if (!validationResult.success) {
      console.error(
        "Invalid link click data:",
        firstZodMessage(validationResult.error),
      );
      return { success: false, error: "Invalid link click data" };
    }

    const {
      eventId,
      linkId,
      viewId,
      documentId,
      dataroomId,
      pageNumber,
      versionNumber,
      href,
      redirectUrl,
      timestamp,
      isPreview,
      proof,
    } = validationResult.data;

    if (isPreview) {
      return { success: true, message: "Preview click not tracked" };
    }

    const context = await resolveAnalyticsCtx({
      linkId,
      viewId: viewId ?? null,
      documentId,
      dataroomId,
      proof,
    });

    if (!context) {
      console.warn(`Invalid linkId in analytics: ${linkId}`);
      return { success: false, error: "Invalid link" };
    }

    await enforceRateLimit({
      namespace: "public",
      bucket: "link-click",
      identifier: viewId ?? linkId,
      limit: 60,
      windowSeconds: 60,
    });

    const finalOrganizationId = context.organizationId;
    const finalDocumentId = context.documentId;
    const finalDataroomId = context.dataRoomId;
    const finalViewerId = context.viewerId ?? null;
    const finalVersionNumber = Math.min(
      Math.max(context.versionNumber ?? versionNumber ?? 1, 1),
      MAX_VERSION_32,
    );

    const headersList = await headers();
    const referer = headersList.get("referer");

    const clickId = eventId ?? newId("click");
    const clickEvent = {
      id: clickId,
      timestamp: formatDateForTinybird(
        boundedEventTime(
          timestamp,
          Date.now(),
          context.viewCreatedAt?.getTime(),
        ),
      ),
      linkId,
      viewId: viewId ?? "",
      viewerId: finalViewerId,
      documentId: finalDocumentId,
      dataroomId: finalDataroomId,
      organizationId: finalOrganizationId,
      pageNumber: pageNumber || undefined,
      versionNumber: finalVersionNumber,
      href,
      redirectUrl,
      referer: referer
        ? getDomainWithoutWWW(referer) || "(direct)"
        : "(direct)",
      refererUrl: referer || "(direct)",
    } satisfies LinkClickEvent;

    await sendLinkClick(clickEvent);

    return { success: true, message: "Link click recorded", id: clickId };
  } catch (error) {
    if (error instanceof ApiError && error.code === "rate_limit_exceeded") {
      throw error;
    }
    console.error("Failed to record link click:", error);
    return {
      success: false,
      error: "Failed to record link click",
      transient: true,
    };
  }
}

export async function recordRoomDocClick(
  data: z.infer<typeof roomDocClickSchema>,
) {
  try {
    const validationResult = roomDocClickSchema.safeParse(data);
    if (!validationResult.success) {
      console.error(
        "Invalid dataroom document click data:",
        firstZodMessage(validationResult.error),
      );
      return { success: false, error: "Invalid dataroom document click data" };
    }

    const {
      linkId,
      viewId,
      documentId,
      dataroomId,
      isPreview,
      proof,
      eventId,
    } = validationResult.data;

    if (isPreview) {
      return { success: true, message: "Preview click not tracked" };
    }

    const context = await resolveAnalyticsCtx({
      linkId,
      viewId: viewId ?? null,
      documentId,
      dataroomId,
      proof,
    });

    if (!context) {
      console.warn(`Invalid linkId in analytics: ${linkId}`);
      return { success: false, error: "Invalid link" };
    }

    // Only the verified room; resolveAnalyticsCtx already rejected a mismatch.
    const finalDataroomId = context.dataRoomId;

    if (!finalDataroomId) {
      console.warn(`Link ${linkId} does not belong to a dataroom`);
      return { success: false, error: "Link does not belong to a dataroom" };
    }

    if (dataroomId && finalDataroomId !== dataroomId) {
      console.warn(`Link ${linkId} does not belong to dataroom ${dataroomId}`);
      return { success: false, error: "Link does not belong to dataroom" };
    }

    await enforceRateLimit({
      namespace: "public",
      bucket: "room-doc-click",
      identifier: viewId ?? linkId,
      limit: 120,
      windowSeconds: 60,
    });

    const finalViewerId = context.viewerId ?? null;
    const finalOrganizationId = context.organizationId;

    if (finalDataroomId && finalOrganizationId) {
      const [docRow, viewPayload] = await Promise.all([
        db.query.document.findFirst({
          where: { id: documentId, organizationId: finalOrganizationId },
          columns: { name: true },
        }),
        viewId
          ? db.query.View.findFirst({
              where: { id: viewId },
              columns: {
                viewerEmail: true,
                dataRoomViewId: true,
                viewType: true,
              },
            })
          : null,
      ]);

      // recordAuditLog already owns retry, waitUntil and failure reporting.
      void recordAuditLog({
        eventId,
        organizationId: finalOrganizationId,
        dataroomId: finalDataroomId,
        linkId,
        groupId: context.groupId ?? undefined,
        action: "DATAROOM_DOCUMENT_VIEWED",
        actor: {
          id: finalViewerId || "anonymous",
          name: viewPayload?.viewerEmail || ANONYMOUS_VIEWER_LABEL,
          email: viewPayload?.viewerEmail ?? undefined,
          type: "VIEWER",
        },
        targets: [
          {
            type: "document",
            id: documentId,
            metadata: { name: docRow?.name },
          },
        ],
        metadata: {
          viewId: viewId || null,
          dataRoomViewId:
            viewPayload?.dataRoomViewId ||
            (viewPayload?.viewType === "DATAROOM_VIEW" ? viewId : null) ||
            null,
        },
      });
    }

    return { success: true, message: "Document click recorded" };
  } catch (error) {
    if (error instanceof ApiError && error.code === "rate_limit_exceeded") {
      throw error;
    }
    console.error("Failed to record document click:", error);
    return { success: false, error: "Failed to record document click" };
  }
}

export async function recordVideoView(data: JsonObject) {
  try {
    const validationResult = videoViewSchema.safeParse(data);
    if (!validationResult.success) {
      console.error(
        "Invalid video view data:",
        firstZodMessage(validationResult.error),
      );
      return { success: false, error: "Invalid video view data" };
    }

    const {
      eventId,
      linkId,
      documentId,
      viewId,
      dataroomId,
      versionNumber,
      time,
      eventType,
      startTime,
      endTime,
      playbackRate,
      volume,
      isMuted,
      isFocused,
      isFullscreen,
      isPreview,
      proof,
    } = validationResult.data;

    if (isPreview) {
      return { success: true, message: "Preview video view not tracked" };
    }

    const context = await resolveAnalyticsCtx({
      linkId,
      viewId,
      documentId,
      dataroomId,
      proof,
    });

    if (!context) {
      console.warn(`Invalid linkId in video analytics: ${linkId}`);
      return { success: false, error: "Invalid link" };
    }

    await enforceRateLimit({
      namespace: "public",
      bucket: "video-view",
      identifier: viewId,
      limit: 240,
      windowSeconds: 60,
    });

    const finalOrganizationId = context.organizationId;
    const finalDocumentId = context.documentId;
    const finalDataroomId = context.dataRoomId;
    const finalViewerId = context.viewerId ?? null;
    const finalVersionNumber = Math.min(
      Math.max(context.versionNumber ?? versionNumber ?? 1, 1),
      MAX_VERSION_32,
    );

    const videoViewId = eventId ?? newId("videoView");
    const videoViewEvent = {
      id: videoViewId,
      linkId,
      documentId: finalDocumentId,
      viewId,
      viewerId: finalViewerId,
      dataroomId: finalDataroomId,
      groupId: context.groupId ?? "",
      organizationId: finalOrganizationId,
      versionNumber: finalVersionNumber,
      time: formatDateForTinybird(
        boundedEventTime(time, Date.now(), context.viewCreatedAt?.getTime()),
      ),
      eventType,
      startTime,
      endTime,
      playbackRate,
      volume,
      isMuted,
      isFocused,
      isFullscreen,
      ...buildAnalyticsEnv(await headers()),
    };

    const tinybirdCheck = videoViewEventSchema.safeParse(videoViewEvent);
    if (!tinybirdCheck.success) {
      console.error(
        "Invalid video view object for Tinybird:",
        JSON.stringify(tinybirdCheck.error.issues, null, 2),
      );
      return {
        success: false,
        error: "Invalid video view payload",
      };
    }

    // Only `played` carries watch-time data (every pipe filters to it); accept-and-discard the rest
    // so storage stops growing for data no surface can read.
    if (tinybirdCheck.data.eventType !== "played") {
      return { success: true, message: "Video event ignored", id: videoViewId };
    }

    await sendVideoView(tinybirdCheck.data);

    return { success: true, message: "Video view recorded", id: videoViewId };
  } catch (error) {
    if (error instanceof ApiError && error.code === "rate_limit_exceeded") {
      throw error;
    }
    console.error("Failed to record video view:", error);
    return {
      success: false,
      error: "Failed to record video view",
      transient: true,
    };
  }
}
