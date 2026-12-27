import { defined } from "@/lib/defined";

import "server-only";

import { NextRequest } from "next/server";
import { waitUntil } from "@vercel/functions";

import {
  emit,
  notifyAgreementAccepted,
  notifyDocumentViewed,
} from "@/features/notifications/server";
import { markViewed } from "@/features/sharing/server";
import type { DataroomGroupAccess } from "@/features/viewer/server/view/auth/gate/authorizeDataroomGroup";
import type { CreatedDataroomView } from "@/features/viewer/server/view/flows/runs/createDataroomView";
import type { DataroomViewLink } from "@/features/viewer/server/view/links/loads/loadDataroomViewLink";
import { linkAgreementDocumentId } from "@/features/viewer/shared/view/links/access/linkAccess";
import {
  auditAgreed,
  auditDataroomViewed,
} from "@/lib/audit/dataroomViewerAudit";
import { sendDocViewedEmail } from "@/lib/emails/sendDocViewed";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

export function scheduleDataroomViewEffects(opts: {
  request: NextRequest;
  link: DataroomViewLink;
  linkId: string;
  dataRoomId: string;
  email: string | undefined;
  effectiveEmail: string | null;
  name: string | undefined;
  isPreview: boolean;
  isNewDataroomView: boolean;
  viewer: {
    id: string;
  } | null;
  viewerIsInternal: boolean;
  group: DataroomGroupAccess | null;
  dataroomView: CreatedDataroomView;
  viewDispatch: Dispatch | null;
}): void {
  const {
    request,
    link,
    linkId,
    dataRoomId,
    email,
    effectiveEmail,
    name,
    isPreview,
    isNewDataroomView,
    viewer,
    viewerIsInternal,
    group,
    dataroomView,
    viewDispatch,
  } = opts;
  const agreementDocumentId = linkAgreementDocumentId(link);
  const groupTarget =
    link.audienceType === "GROUP" && link.groupId && group
      ? { groupId: link.groupId, groupName: group.name }
      : {};
  const agreementAccepted = Boolean(dataroomView.agreementAcceptance);
  const agreementFresh =
    agreementAccepted && !dataroomView.agreementAcceptance?.replayed;
  if (agreementFresh) {
    auditAgreed({
      organizationId: defined(link.organizationId),
      roomId: dataRoomId,
      linkId,
      groupId: groupTarget.groupId,
      isInternal: viewerIsInternal,
      viewId: dataroomView.id,
      actor: {
        id: viewer?.id,
        email:
          dataroomView.agreementAcceptance?.viewerEmail ??
          effectiveEmail ??
          email,
        name,
      },
      doc: {
        id: defined(agreementDocumentId),
        name: link.agreementDocument?.name ?? null,
      },
      req: request,
    });
  }
  if (viewDispatch) {
    enqueueWebhooks(defined(link.organizationId), viewDispatch);
  }
  if (!isPreview && link.organizationId && dataRoomId) {
    if (isNewDataroomView) {
      auditDataroomViewed({
        organizationId: link.organizationId,
        dataRoomId,
        linkId,
        linkName: link.name,
        ...groupTarget,
        viewId: dataroomView.id,
        viewer: {
          id: viewer?.id,
          email: effectiveEmail || email,
          name,
        },
        isInternal: viewerIsInternal,
        req: request,
      });
    }
  }
  const viewedAt = new Date();
  waitUntil(
    Promise.allSettled([
      isNewDataroomView &&
      !isPreview &&
      link.enableNotification &&
      link.dataRoomId
        ? emit("view:dataroom:email", () =>
            sendDocViewedEmail({
              linkId,
              organizationId: defined(link.organizationId),
              documentName: null,
              linkName: link.name || "Untitled Link",
              viewerId: viewer?.id ?? null,
              viewerEmail: effectiveEmail || email || null,
              viewerName: name || null,
              dataRoomId,
              viewedAt,
            }),
          )
        : Promise.resolve(),
      isNewDataroomView &&
      !isPreview &&
      link.enableNotification &&
      link.dataRoomId
        ? emit("view:dataroom", () =>
            notifyDocumentViewed({
              linkId,
              organizationId: defined(link.organizationId),
              linkName: link.name || "Untitled Link",
              viewerEmail: effectiveEmail || email || null,
              viewerName: name || null,
              viewerId: viewer?.id ?? null,
              dataRoomId,
              viewedAt,
            }),
          )
        : Promise.resolve(),
      agreementFresh && !isPreview && !viewerIsInternal
        ? emit("agreement:accepted", () =>
            notifyAgreementAccepted({
              organizationId: defined(link.organizationId),
              linkId,
              viewId: dataroomView.id,
              agreementDocumentId: defined(agreementDocumentId),
              dataRoomId,
              viewerId: viewer?.id ?? null,
              viewerEmail:
                dataroomView.agreementAcceptance?.viewerEmail ?? null,
              viewerName: name ?? null,
            }),
          )
        : Promise.resolve(),
      isNewDataroomView && !isPreview && dataroomView.id
        ? markViewed({
            linkId,
            viewerEmail: effectiveEmail || email || null,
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
}
