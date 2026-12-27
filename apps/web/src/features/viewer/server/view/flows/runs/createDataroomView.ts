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
} from "@/features/datarooms/server";
import type {
  AgreementAcceptanceMetadata,
  InsertedAgreementAcceptance,
} from "@/features/viewer/server/utils/tokens/agreementAcceptance";
import { bumpViewCounts } from "@/features/viewer/server/view/analytics/visitCounters";
import { openViewNeedsIdentityAttach } from "@/features/viewer/server/view/auth/tokens/viewIdentity";
import { recordAgreementAcceptanceRecord } from "@/features/viewer/server/view/flows/runs/recordAgreementAcceptance";
import type { DataroomViewLink } from "@/features/viewer/server/view/links/loads/loadDataroomViewLink";
import {
  assertAgreementViewerName,
  attachIdentityToOpenView,
} from "@/features/viewer/server/view/sessions/createViewSession";
import { linkAgreementDocumentId } from "@/features/viewer/shared/view/links/access/linkAccess";
import { ApiError } from "@/lib/api/errors";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import {
  buildLinkViewDispatch,
  linkViewEventArgs,
} from "@/lib/webhooks/emitOperations";

export type CreatedDataroomView = {
  id: string;
  agreementAcceptance?: InsertedAgreementAcceptance | null | undefined;
};
export type DataroomView = {
  dataroomView: CreatedDataroomView | null;
  isNewDataroomView: boolean;
  viewDispatch: Dispatch | null;
};

export async function createDataroomView(opts: {
  link: DataroomViewLink;
  linkId: string;
  dataRoomId: string;
  email: string | undefined;
  effectiveEmail: string | null;
  name: string | undefined;
  isEmailVerified: boolean;
  isPreview: boolean;
  existingSessionViewId: string | null | undefined;
  hasExistingSession: boolean;
  viewer: {
    id: string;
  } | null;
  agreementAcceptance: AgreementAcceptanceMetadata | null;
}): Promise<DataroomView> {
  const {
    link,
    linkId,
    dataRoomId,
    email,
    effectiveEmail,
    name,
    isEmailVerified,
    isPreview,
    existingSessionViewId,
    hasExistingSession,
    viewer,
    agreementAcceptance,
  } = opts;
  let dataroomView: CreatedDataroomView | null = null;
  if (existingSessionViewId && !isPreview) {
    // A deep-linked document can be the room visit itself. Resuming it here
    // keeps one visit to one audit row when the viewer later opens the room.
    const existing =
      (await loadRoomView({
        viewId: existingSessionViewId,
        linkId,
        dataRoomId,
      })) ??
      (await loadDeepLinkRoomSessionView({
        viewId: existingSessionViewId,
        linkId,
        dataRoomId,
      }));
    if (existing) {
      const identity = {
        viewerEmail: effectiveEmail || email || null,
        viewerName: name,
        viewerId: viewer?.id,
        verified: isEmailVerified,
      };
      if (
        openViewNeedsIdentityAttach(
          {
            viewerId: existing.viewerId ?? null,
            viewerEmail: existing.viewerEmail ?? null,
            viewerName: existing.viewerName ?? null,
          },
          { email: identity.viewerEmail, name: identity.viewerName },
        )
      ) {
        await attachIdentityToOpenView({
          viewId: existing.id,
          identity,
        });
      }
      dataroomView = { id: existing.id };
      if (agreementAcceptance && linkAgreementDocumentId(link)) {
        const acceptance = await db.transaction((tx) =>
          recordAgreementAcceptanceRecord({
            tx,
            viewId: existing.id,
            organizationId: link.organizationId,
            agreementDocumentId: linkAgreementDocumentId(link),
            acceptance: agreementAcceptance,
            emitWebhookNow: true,
          }),
        );
        dataroomView = {
          id: existing.id,
          agreementAcceptance: acceptance,
        };
      }
    }
  }
  if (dataroomView || isPreview) {
    return { dataroomView, isNewDataroomView: false, viewDispatch: null };
  }
  assertAgreementViewerName({
    enableAgreement: link.enableAgreement,
    viewerName: name,
  });
  const createdView = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(View)
      .values({
        linkId,
        viewerEmail: effectiveEmail || email || null,
        viewerName: name,
        dataRoomId,
        organizationId: defined(link.organizationId),
        viewerId: viewer?.id,
        verified: isEmailVerified,
        viewType: "DATAROOM_VIEW",
        // The link decides the group; the request body never does.
        groupId: link.groupId || undefined,
        verificationSyncedAt: verificationLedger({
          dataroomId: dataRoomId,
          verified: isEmailVerified,
        }),
      })
      .returning({ id: View.id, viewedAt: View.viewedAt });
    if (!created) {
      throw new ApiError({
        code: "internal_server_error",
        message: "Failed to create dataroom view",
      });
    }
    await bumpViewCounts(tx, {
      linkId,
      viewerId: viewer?.id,
      viewType: "DATAROOM_VIEW",
    });
    let agreementAcceptanceMarker: InsertedAgreementAcceptance | null = null;
    if (agreementAcceptance && linkAgreementDocumentId(link)) {
      agreementAcceptanceMarker = await recordAgreementAcceptanceRecord({
        tx,
        viewId: created.id,
        organizationId: link.organizationId,
        agreementDocumentId: linkAgreementDocumentId(link),
        acceptance: agreementAcceptance,
        emitWebhookNow: true,
      });
    }
    // Same gate as the effect layer: an inserted-but-unenqueued row would still
    // be relayed by the sweeper.
    const dispatch =
      link.organizationId && !hasExistingSession
        ? await buildLinkViewDispatch(
            tx,
            linkViewEventArgs(link.organizationId, link, {
              documentId: null,
              dataroomId: dataRoomId,
              viewer: {
                id: viewer?.id ?? null,
                email:
                  agreementAcceptanceMarker?.viewerEmail ??
                  effectiveEmail ??
                  email ??
                  null,
                name: name || null,
              },
              agreementAccepted: Boolean(agreementAcceptanceMarker),
              dataroom: { id: dataRoomId },
            }),
          )
        : null;
    return {
      view: {
        id: created.id,
        viewedAt: created.viewedAt,
        agreementAcceptance: agreementAcceptanceMarker,
      },
      dispatch,
    };
  });
  grantRoomVisit({
    id: createdView.view.id,
    organizationId: defined(link.organizationId),
    dataRoomId,
    viewedAt: createdView.view.viewedAt,
    verified: isEmailVerified,
  });
  return {
    dataroomView: createdView.view,
    isNewDataroomView: true,
    viewDispatch: createdView.dispatch,
  };
}
