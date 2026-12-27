import { defined } from "@/lib/defined";

import "server-only";

import { NextRequest } from "next/server";
import { waitUntil } from "@vercel/functions";

import { recordViewMetadata } from "@/features/analytics/server";
import {
  emit,
  notifyAgreementAccepted,
  notifyDocumentViewed,
} from "@/features/notifications/server";
import { markViewed } from "@/features/sharing/server";
import { policyHash } from "@/features/viewer/server/session/resolveSession";
import type { InsertedAgreementAcceptance } from "@/features/viewer/server/utils/tokens/agreementAcceptance";
import { createViewAssetToken } from "@/features/viewer/server/utils/tokens/viewAssetToken";
import type { DataroomGroupAccess } from "@/features/viewer/server/view/auth/gate/authorizeDataroomGroup";
import type { DocumentViewLink } from "@/features/viewer/server/view/links/loads/loadDocumentViewLink";
import { linkAgreementDocumentId } from "@/features/viewer/shared/view/links/access/linkAccess";
import {
  auditAgreed,
  auditDataroomViewed,
} from "@/lib/audit/dataroomViewerAudit";
import { sendDocViewedEmail } from "@/lib/emails/sendDocViewed";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

export function scheduleViewEffects(opts: {
  request: NextRequest;
  link: DocumentViewLink;
  linkId: string;
  documentId: string;
  email: string | undefined;
  effectiveEmail: string | null;
  name: string | undefined;
  isPreview: boolean;
  viewer: {
    id: string;
    verified: boolean;
  } | null;
  viewerIsInternal: boolean;
  group: DataroomGroupAccess | null;
  newView: {
    id: string;
    agreementAcceptance?: InsertedAgreementAcceptance | null | undefined;
  };
  isNewView: boolean;
  isDownloadOnly: boolean;
  isRoomSessionView?: boolean | undefined;
  assetToken: string | null;
  viewDataRoomId: string | undefined;
  viewType: "DATAROOM_VIEW" | "DOCUMENT_VIEW";
  versionNumber: number;
  documentVersionId: string | null;
  viewDispatch: Dispatch | null;
}): string | null {
  const {
    request,
    link,
    linkId,
    documentId,
    email,
    effectiveEmail,
    name,
    isPreview,
    viewer,
    viewerIsInternal,
    group,
    newView,
    isNewView,
    isDownloadOnly,
    isRoomSessionView,
    viewDataRoomId,
    versionNumber,
    documentVersionId,
    viewDispatch,
  } = opts;
  const agreementDocumentId = linkAgreementDocumentId(link);
  let assetToken = opts.assetToken;
  const roomId = viewDataRoomId || link.dataRoomId;
  const groupTarget =
    link.audienceType === "GROUP" && link.groupId && group
      ? { groupId: link.groupId, groupName: group.name }
      : {};
  const agreementAccepted = Boolean(newView.agreementAcceptance);
  // Audit every acceptance: room-scoped when a room is attached, org-scoped
  // ("" bucket) for standalone document links — the compliance trail must
  // not depend on link topology.
  const agreementAudited =
    agreementAccepted && !isPreview && !newView.agreementAcceptance?.replayed;
  if (agreementAudited) {
    auditAgreed({
      organizationId: defined(link.organizationId),
      roomId: roomId ?? "",
      linkId,
      groupId: groupTarget.groupId,
      isInternal: viewerIsInternal,
      viewId: newView.id,
      actor: {
        id: viewer?.id,
        email: newView.agreementAcceptance?.viewerEmail ?? email,
        name,
      },
      doc: {
        id: defined(agreementDocumentId),
        name: link.agreementDocument?.name ?? null,
      },
      req: request,
    });
  }
  // A deep-linked room document with no landing view is the visit; record it only when no room view is attached.
  if (
    isRoomSessionView &&
    isNewView &&
    !isPreview &&
    roomId &&
    link.organizationId
  ) {
    auditDataroomViewed({
      organizationId: link.organizationId,
      dataRoomId: roomId,
      linkId,
      linkName: link.name,
      ...groupTarget,
      viewId: newView.id,
      viewer: {
        id: viewer?.id,
        email: effectiveEmail || email || null,
        name,
      },
      isInternal: viewerIsInternal,
      req: request,
    });
  }
  if (newView.id && !assetToken) {
    assetToken = createViewAssetToken({
      linkId,
      viewId: newView.id,
      documentId: documentId || undefined,
      versionId: documentVersionId,
      policyHash: policyHash(link),
    });
  }
  if (viewDispatch) {
    enqueueWebhooks(defined(link.organizationId), viewDispatch);
  }
  // One clock for both channels: a UTC-midnight straddle between two
  // separate new Date() calls would fork the day bucket.
  const viewedAt = new Date();
  const snapshotHeaders = new Headers(request.headers);
  waitUntil(
    Promise.allSettled([
      // Location, referrer and user agent only - no time tracking for download-only views
      !isPreview && isNewView && isDownloadOnly
        ? recordViewMetadata({
            viewId: newView.id,
            linkId,
            documentId: documentId || link.documentId || null,
            viewerId: viewer?.id ?? null,
            dataroomId: viewDataRoomId || link.dataRoomId || null,
            versionNumber,
            headersList: snapshotHeaders,
          })
        : Promise.resolve(),
      // Document views only (standalone or from datarooms); dataroom access
      // notifications are sent by the view-dataroom route.
      isNewView &&
      !isPreview &&
      !isDownloadOnly &&
      link.enableNotification &&
      (link.documentId || (documentId && viewDataRoomId))
        ? emit("view:document:email", () =>
            sendDocViewedEmail({
              linkId,
              organizationId: defined(link.organizationId),
              documentName: documentId ? undefined : null, // Will be fetched in the function
              linkName: link.name || "Untitled Link",
              viewerId: viewer?.id ?? null,
              viewerEmail: email || null,
              viewerName: name || null,
              dataRoomId: viewDataRoomId,
              viewedAt,
            }),
          )
        : Promise.resolve(),
      isNewView &&
      !isPreview &&
      link.enableNotification &&
      (link.documentId || (documentId && viewDataRoomId))
        ? emit("view:document", () =>
            notifyDocumentViewed({
              linkId,
              organizationId: defined(link.organizationId),
              linkName: link.name || "Untitled Link",
              viewerEmail: email || null,
              viewerName: name || null,
              viewerId: viewer?.id ?? null,
              documentId: documentId || link.documentId || null,
              dataRoomId: viewDataRoomId ?? null,
              isDownloadOnly,
              viewedAt,
            }),
          )
        : Promise.resolve(),
      agreementAccepted &&
      !isPreview &&
      !viewerIsInternal &&
      !newView.agreementAcceptance?.replayed
        ? emit("agreement:accepted", () =>
            notifyAgreementAccepted({
              organizationId: defined(link.organizationId),
              linkId,
              viewId: newView.id,
              agreementDocumentId: defined(agreementDocumentId),
              dataRoomId: roomId ?? null,
              viewerId: viewer?.id ?? null,
              viewerEmail: newView.agreementAcceptance?.viewerEmail ?? null,
              viewerName: name ?? null,
            }),
          )
        : Promise.resolve(),
      isNewView && !isPreview && newView.id
        ? markViewed({
            linkId,
            viewerEmail: email || null,
            viewedAt: new Date(),
          })
        : Promise.resolve(),
    ]).then((results) => {
      for (const result of results) {
        if (result.status === "rejected") {
          console.error("View side effect failed:", result.reason);
        }
      }
    }),
  );
  return assetToken;
}
