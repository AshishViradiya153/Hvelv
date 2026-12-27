import { recordAgreementAcceptanceRecord } from "@/features/viewer/server/view/flows/runs/recordAgreementAcceptance";
import { defined } from "@/lib/defined";

import "server-only";

import { db } from "@hvelv/db";
import { View } from "@hvelv/db/schema";

import {
  grantRoomVisit,
  verificationLedger,
} from "@/features/analytics/server";
import {
  loadDeepLinkRoomSessionView,
  loadRoomView,
  type DataroomSession,
} from "@/features/datarooms/server";
import { bumpDocumentViewCount } from "@/features/documents/server";
import type {
  AgreementAcceptanceMetadata,
  InsertedAgreementAcceptance,
} from "@/features/viewer/server/utils/tokens/agreementAcceptance";
import { bumpViewCounts } from "@/features/viewer/server/view/analytics/visitCounters";
import type { DocumentViewLink } from "@/features/viewer/server/view/links/loads/loadDocumentViewLink";
import {
  assertAgreementViewerName,
  documentIsDownloadOnly,
} from "@/features/viewer/server/view/sessions/createViewSession";
import { linkAgreementDocumentId } from "@/features/viewer/shared/view/links/access/linkAccess";
import { ApiError } from "@/lib/api/errors";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import {
  buildLinkViewDispatch,
  linkViewEventArgs,
} from "@/lib/webhooks/emitOperations";

export type GatedView = {
  newView: {
    id: string;
    agreementAcceptance?: InsertedAgreementAcceptance | null | undefined;
  };
  isNewView: boolean;
  isDownloadOnly: boolean;
  isRoomSessionView: boolean;
  assetToken: string | null;
  viewDispatch: Dispatch | null;
};
export async function createGatedDocumentView(opts: {
  link: DocumentViewLink;
  linkId: string;
  documentId: string;
  requestDataRoomId: string | null | undefined;
  email: string | undefined;
  effectiveEmail: string | null | undefined;
  name: string | undefined;
  isEmailVerified: boolean;
  isDataroomDocument: string | false | null | undefined;
  existingDataroomSession: DataroomSession | null;
  agreementAcceptance: AgreementAcceptanceMetadata | null;
  viewer: {
    id: string;
    verified: boolean;
  } | null;
  assetToken: string | null;
  viewDataRoomId: string | undefined;
  viewType: "DATAROOM_VIEW" | "DOCUMENT_VIEW";
  finalDocumentId: string | null | undefined;
}): Promise<GatedView> {
  const {
    link,
    linkId,
    documentId,
    requestDataRoomId,
    email,
    effectiveEmail,
    name,
    isEmailVerified,
    isDataroomDocument,
    existingDataroomSession,
    agreementAcceptance,
    viewer,
    viewDataRoomId,
    viewType,
    finalDocumentId,
    assetToken,
  } = opts;
  // A room session already recorded the viewer's name when the agreement was
  // accepted at the room landing; document opens resume that session and must
  // not demand the name again from the client.
  const viewerName = name || existingDataroomSession?.viewerName;
  assertAgreementViewerName({
    isAgreementDocument: link.document?.isAgreement,
    enableAgreement: link.enableAgreement,
    viewerName: viewerName || null,
  });
  const sessionViewId = existingDataroomSession?.viewId?.trim() || null;
  // A room or collect link opens documents other than its own.
  const opensOtherDocument = Boolean(
    finalDocumentId && finalDocumentId !== link.documentId,
  );
  const [documentResult, dataroomViewResult] = await Promise.all([
    opensOtherDocument
      ? db.query.document
          .findFirst({
            columns: {
              downloadOnly: true,
              type: true,
              fileSize: true,
            },
            where: {
              id: defined(finalDocumentId),
              organizationId: defined(link.organizationId),
            },
            with: {
              DocumentVersions: {
                columns: { contentType: true },
                where: { isPrimary: true },
                limit: 1,
              },
            },
          })
          .then((row) =>
            row
              ? {
                  ...row,
                  versions: row.DocumentVersions,
                }
              : null,
          )
      : Promise.resolve(null),
    isDataroomDocument &&
    requestDataRoomId &&
    link.linkType !== "FILE_REQUEST_LINK"
      ? (async () => {
          if (!sessionViewId) return null;
          // Only the active session's room view may resume a visit; another view would
          // misattribute or hide it in the audit log.
          return (
            (await loadRoomView({
              viewId: sessionViewId,
              linkId,
              dataRoomId: requestDataRoomId,
            })) ??
            (await loadDeepLinkRoomSessionView({
              viewId: sessionViewId,
              linkId,
              dataRoomId: requestDataRoomId,
            }))
          );
        })()
      : Promise.resolve(null),
  ]);
  const openedDoc = opensOtherDocument ? documentResult : link.document;
  const isDownloadOnly = documentIsDownloadOnly(openedDoc);
  const dataroomViewId = dataroomViewResult?.id;
  // With no room landing view to resume, this deep-linked document is the
  // visit itself: count it like the DATAROOM_VIEWED audit row it produces.
  const isRoomSessionView = viewType === "DATAROOM_VIEW" && !dataroomViewResult;
  // Always create new view for dataroom documents (even if session exists)
  const newView = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(View)
      .values({
        linkId,
        viewerEmail: effectiveEmail || email || null,
        viewerName: viewerName || null,
        documentId: finalDocumentId || documentId,
        dataRoomId: viewDataRoomId,
        dataRoomViewId: dataroomViewId,
        organizationId: defined(link.organizationId),
        // The link decides the group; the request body never does.
        groupId: link.groupId || undefined,
        viewerId: viewer?.id,
        verified: isEmailVerified,
        viewType,
        isDownloadOnly,
        verificationSyncedAt: verificationLedger({
          dataroomId: viewDataRoomId,
          verified: isEmailVerified,
        }),
      })
      .returning({ id: View.id, viewedAt: View.viewedAt });
    if (!created) {
      throw new ApiError({
        code: "internal_server_error",
        message: "Failed to create view",
      });
    }
    const openedDocumentId = finalDocumentId || documentId;
    await bumpViewCounts(tx, {
      linkId,
      viewerId: viewer?.id,
      viewType,
      documentId: openedDocumentId,
      isRoomSessionView,
    });
    await bumpDocumentViewCount(tx, openedDocumentId, link.organizationId);
    let agreementAcceptanceMarker: InsertedAgreementAcceptance | null = null;
    const agreementDocumentId = linkAgreementDocumentId(link);
    if (agreementAcceptance && agreementDocumentId) {
      const rootAcceptance = dataroomViewId
        ? await tx.query.AgreementResponse.findFirst({
            columns: { id: true },
            where: {
              viewId: dataroomViewId,
              documentId: agreementDocumentId,
              documentVersionId: agreementAcceptance.documentVersionId,
              viewerEmail: agreementAcceptance.viewerEmail,
            },
          })
        : null;
      agreementAcceptanceMarker = await recordAgreementAcceptanceRecord({
        tx,
        viewId: created.id,
        organizationId: link.organizationId,
        agreementDocumentId,
        acceptance: agreementAcceptance,
        alreadyRecordedOnRoot: Boolean(rootAcceptance),
        emitWebhookNow: true,
      });
    }
    return {
      view: {
        id: created.id,
        viewedAt: created.viewedAt,
        agreementAcceptance: agreementAcceptanceMarker,
      },
      // Decided here, not at effect time: an inserted-but-unenqueued row would
      // still be relayed by the sweeper, breaking session suppression.
      dispatch:
        link.organizationId &&
        (viewType !== "DATAROOM_VIEW" || !existingDataroomSession)
          ? await buildLinkViewDispatch(
              tx,
              linkViewEventArgs(link.organizationId, link, {
                viewer: {
                  id: viewer?.id ?? null,
                  email:
                    agreementAcceptanceMarker?.viewerEmail ??
                    effectiveEmail ??
                    email ??
                    null,
                  name: viewerName || null,
                },
                agreementAccepted: Boolean(agreementAcceptanceMarker),
              }),
            )
          : null,
    };
  });
  grantRoomVisit({
    id: newView.view.id,
    organizationId: defined(link.organizationId),
    dataRoomId: viewDataRoomId,
    viewedAt: newView.view.viewedAt,
    verified: isEmailVerified,
  });
  return {
    newView: newView.view,
    isNewView: true,
    isDownloadOnly,
    isRoomSessionView,
    assetToken,
    viewDispatch: newView.dispatch,
  };
}
