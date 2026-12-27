import { defined } from "@/lib/defined";

import "server-only";

import { db } from "@hvelv/db";

import { featureAllowed } from "@/features/billing/server";
import { plain, ref } from "@/features/notifications/server/emitters/text";
import { notifyView } from "@/features/notifications/server/notify";
import { encodeBody } from "@/features/notifications/shared/bodies";
import { resolveNotifyEnabled, viewDedupeKey } from "@/lib/emails/notifyLink";
import {
  resolveLinkAudience,
  resolveViewActor,
} from "@/lib/emails/notifyRecipients";
import { roomUrlBySlug } from "@/lib/utils/routes/dataroomRoutes";
import { getOrgDocDetailUrl } from "@/lib/utils/routes/orgDocumentsRoutes";

interface ViewEmit {
  linkId: string;
  organizationId: string;
  linkName: string;
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
  viewerId?: string | null | undefined;
  documentId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  isDownloadOnly?: boolean | undefined;
  /** True only for an actual download, never for opening a download-only file. */
  downloaded?: boolean | undefined;
  viewedAt?: Date | undefined;
}
/** Actual-download counterpart of {@link notifyDocumentViewed}. */
export async function notifyDocumentDownloaded(input: ViewEmit): Promise<void> {
  await notifyDocumentViewed({ ...input, downloaded: true });
}

/** In-app mirror of `sendDocViewedEmail`; one coalesced row per viewer/day. */
export async function notifyDocumentViewed(input: ViewEmit): Promise<void> {
  const link = await db.query.Link.findFirst({
    columns: {
      enableNotification: true,
      documentId: true,
      dataRoomId: true,
      linkType: true,
    },
    where: { id: input.linkId, organizationId: input.organizationId },
    with: {
      Organization: { columns: { slug: true } },
      document_documentId: { columns: { name: true } },
      dataRoom: { columns: { name: true } },
    },
  });
  if (
    !link ||
    !resolveNotifyEnabled({
      linkEnableNotification: link.enableNotification,
    }) ||
    // Downgrade pauses notifications at emission; the flag stays on the row.
    !(await featureAllowed(input.organizationId, "linkNotify"))
  ) {
    return;
  }
  const viewDataRoomId = input.dataRoomId || link.dataRoomId;
  const isDocumentFromDataroom = link.documentId && viewDataRoomId;
  const isDataroomLink =
    link.linkType === "DATAROOM_LINK" && link.dataRoomId && !link.documentId;
  const isDocumentLink =
    link.linkType === "DOCUMENT_LINK" && link.documentId && !viewDataRoomId;
  if (!isDocumentFromDataroom && !isDataroomLink && !isDocumentLink) return;
  const slug = link.Organization?.slug ?? input.organizationId;
  const deepLink = isDocumentFromDataroom
    ? roomUrlBySlug(slug, viewDataRoomId)
    : isDataroomLink
      ? roomUrlBySlug(slug, defined(link.dataRoomId))
      : getOrgDocDetailUrl(slug, defined(link.documentId));
  const [recipients, actorUserId] = await Promise.all([
    resolveLinkAudience(db, {
      organizationId: input.organizationId,
      linkId: input.linkId,
    }),
    resolveViewActor(db, {
      organizationId: input.organizationId,
      viewerEmail: input.viewerEmail,
    }),
  ]);
  if (recipients.length === 0) return;
  const viewerLabel = input.viewerName || input.viewerEmail || "Someone";
  // Name the content, not the auto-generated `Link_<id>` title.
  const targetName =
    link.document_documentId?.name.trim() || link.dataRoom?.name.trim();
  // Opening a download-only file is a view, not a download: DOWNLOAD is
  // emitted only from actual download paths (downloaded flag).
  const kind = input.downloaded
    ? "DOWNLOAD"
    : isDataroomLink
      ? "VIEW_DATAROOM"
      : "VIEW_DOCUMENT";
  await notifyView(db, {
    organizationId: input.organizationId,
    // notifyView drops members excluded from this room.
    dataRoomId: viewDataRoomId ?? null,
    kind,
    userIds: recipients,
    body: encodeBody(input.downloaded ? "contentDownloaded" : "contentViewed", {
      viewer: ref(viewerLabel, "viewer", input.viewerId),
      target: targetName
        ? plain(targetName)
        : ref(input.linkName || "Untitled Link", "link", input.linkId),
    }),
    deepLink,
    actorUserId,
    dedupeKey: viewDedupeKey({
      linkId: input.linkId,
      viewerId: input.viewerId,
      viewerEmail: input.viewerEmail,
      viewerName: input.viewerName,
      viewedAt: input.viewedAt ?? new Date(),
      kind,
      downloaded: input.downloaded,
    }),
    // Thread by purpose: routine view/download triage must not mark
    // link-alert threads (expiry/disabled) read.
    subscriptionKey:
      kind === "DOWNLOAD"
        ? `link-download:${input.linkId}`
        : `link-view:${input.linkId}`,
  });
}
