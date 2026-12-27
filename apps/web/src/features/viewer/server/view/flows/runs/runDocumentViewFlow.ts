import { defined } from "@/lib/defined";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db } from "@hvelv/db";

import type { DataroomSession } from "@/features/datarooms/server";
import { loadDocEnforcementFlags } from "@/features/sharing/server";
import { policyHash } from "@/features/viewer/server/session/resolveSession";
import type {
  AgreementAcceptanceMetadata,
  InsertedAgreementAcceptance,
} from "@/features/viewer/server/utils/tokens/agreementAcceptance";
import { createViewAssetToken } from "@/features/viewer/server/utils/tokens/viewAssetToken";
import { readAnalyticsFromRequest } from "@/features/viewer/server/utils/tracking/analyticsProof";
import { resolveViewViewer } from "@/features/viewer/server/view/analytics/viewViewer";
import {
  authorizeDataroomGroup,
  type DataroomGroupAccess,
} from "@/features/viewer/server/view/auth/gate/authorizeDataroomGroup";
import { assertViewDocAccess } from "@/features/viewer/server/view/auth/gate/viewDocumentAccess";
import { scheduleViewEffects } from "@/features/viewer/server/view/flows/effects/scheduleViewEffects";
import { createGatedDocumentView } from "@/features/viewer/server/view/flows/runs/createGatedDocumentView";
import { finalizeViewResponse } from "@/features/viewer/server/view/flows/runs/finalizeViewResponse";
import { viewScopeForLink } from "@/features/viewer/server/view/flows/runs/viewScope";
import type { DocumentViewLink } from "@/features/viewer/server/view/links/loads/loadDocumentViewLink";
import type { PreloadedDocVersion } from "@/features/viewer/server/view/links/loads/loadLatestDocVersion";
import {
  createDocViewSession,
  normalizeViewerEmail,
} from "@/features/viewer/server/view/sessions/createViewSession";
import { linkHasViewerGate } from "@/features/viewer/shared/view/links/access/linkAccess.ts";
import { handleAndReturnError } from "@/lib/api/errors";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import {
  buildLinkViewDispatch,
  linkViewEventArgs,
} from "@/lib/webhooks/emitOperations";

type AuthSession = Parameters<typeof resolveViewViewer>[0]["session"];
export async function runDocumentViewFlow(opts: {
  request: NextRequest;
  link: DocumentViewLink;
  linkId: string;
  documentId: string;
  requestDataRoomId: string | null | undefined;
  email: string | undefined;
  name: string | undefined;
  isEmailVerified: boolean;
  isPreview: boolean;
  isTeamMember: boolean;
  isDataroomDocument: string | false | null | undefined;
  existingDataroomSession: DataroomSession | null;
  authSession: AuthSession;
  agreementAcceptance: AgreementAcceptanceMetadata | null;
  previewToken: string | null | undefined;
  plainAuthToken: string | null;
  assetToken: string | null;
  preloadedDocVersion: PreloadedDocVersion | null;
  docVersionId: string | null;
  versionNumber: number;
}): Promise<NextResponse> {
  const {
    request,
    link,
    linkId,
    documentId,
    requestDataRoomId,
    name,
    isPreview,
    isTeamMember,
    isDataroomDocument,
    existingDataroomSession,
    authSession,
    agreementAcceptance,
    previewToken,
    plainAuthToken,
    preloadedDocVersion,
    docVersionId,
    versionNumber,
  } = opts;
  const email = opts.email;
  let isEmailVerified = opts.isEmailVerified;
  let assetToken = opts.assetToken;
  try {
    let canDownloadDocument = false;
    const permDocId = documentId || link.documentId;
    if (isDataroomDocument && permDocId) {
      const effectiveGroupId =
        link.audienceType === "GROUP" ? link.groupId || undefined : undefined;
      const enforcement = await loadDocEnforcementFlags(db, {
        dataRoomId: defined(requestDataRoomId),
        documentId: permDocId,
        linkId,
        audienceType: link.audienceType,
        groupId: effectiveGroupId ?? null,
        linkAllowDownload: link.allowDownload ?? false,
        downloadOnly: preloadedDocVersion?.document.downloadOnly ?? false,
        isPreview,
        // No fused admission here: viewer identity resolves below this
        // block, and authorizeDataroomGroup gates GROUP at entry.
      });
      if (!enforcement.placed) {
        // Not part of the dataroom, so not viewable through this link.
        return NextResponse.json(
          {
            message: "You don't have permission to access this content.",
          },
          { status: 403 },
        );
      }
      const canViewDocument = enforcement.effective.canView;
      canDownloadDocument = enforcement.effective.canDownload;
      if (!canViewDocument) {
        return NextResponse.json(
          {
            message: "You don't have permission to access this content.",
          },
          { status: 403 },
        );
      }
    }
    let viewer: {
      id: string;
      verified: boolean;
    } | null = null;
    let effectiveEmail: string | null = null;
    let viewerIsInternal = false;
    let group: DataroomGroupAccess | null = null;
    if (email && !isPreview) {
      const result = await resolveViewViewer({
        organizationId: defined(link.organizationId),
        email,
        verified: isEmailVerified,
        session: authSession,
        documentId,
      });
      viewer = result.viewer;
      effectiveEmail = result.email;
      viewerIsInternal = result.isInternal;
      isEmailVerified = result.verified;
    }

    // A stored GROUP audience is authoritative even on non-room doc links; gating on
    // isDataroomDocument lets outsiders through.
    if (link.audienceType === "GROUP") {
      const groupAuth = await authorizeDataroomGroup({
        audienceType: link.audienceType,
        groupId: link.groupId,
        viewer,
        isPreview,
        effectiveEmail,
        organizationId: link.organizationId,
      });
      if (!groupAuth.ok) return groupAuth.response;
      group = groupAuth.group;
    }

    if (link.linkType === "FILE_REQUEST_LINK") {
      const access = await assertViewDocAccess({
        link,
        documentId,
        isPreview,
        downloadOnly: preloadedDocVersion?.document.downloadOnly ?? false,
        sourceLinkId: preloadedDocVersion?.document.sourceLinkId ?? null,
        uploadedByViewerId:
          preloadedDocVersion?.document.uploadedByViewerId ?? null,
        viewerId: isEmailVerified ? (viewer?.id ?? null) : null,
      });
      canDownloadDocument = access.canDownload;
    }
    let newView: {
      id: string;
      agreementAcceptance?: InsertedAgreementAcceptance | null | undefined;
    } | null = null;
    let isNewView = false;
    let viewDispatch: Dispatch | null = null;
    let analyticsProof: string | null = null;
    let isRoomSessionView = false;
    if (!isPreview) {
      const { viewDataRoomId, viewType } = viewScopeForLink({
        linkType: link.linkType,
        requestDataRoomId,
        linkDataRoomId: link.dataRoomId,
        documentId,
      });
      const finalDocumentId = documentId || link.documentId;
      let isDownloadOnly = false;
      if (
        viewType === "DOCUMENT_VIEW" &&
        !isDataroomDocument &&
        !linkHasViewerGate(link)
      ) {
        const attachEmail = normalizeViewerEmail(email);
        const session = await createDocViewSession({
          linkId,
          organizationId: link.organizationId,
          documentId: finalDocumentId,
          document: link.document,
          proof: readAnalyticsFromRequest(request, linkId),
          versionNumber,
          documentVersionId: docVersionId,
          identity: {
            viewerEmail: attachEmail,
            viewerName: name || null,
            viewerId: viewer?.id ?? null,
            verified: isEmailVerified,
          },
          isAgreementDocument: link.document?.isAgreement,
          enableAgreement: link.enableAgreement,
          dataroomId: viewDataRoomId || null,
          groupId: link.groupId ?? null,
          policyHash: policyHash(link),
        });
        newView = { id: session.viewId, agreementAcceptance: null };
        isNewView = session.isNewView;
        isDownloadOnly = session.isDownloadOnly;
        assetToken = session.assetToken;
        analyticsProof = session.analyticsProof;
        if (session.viewerId) {
          viewer = { id: session.viewerId, verified: isEmailVerified };
        }
        if (link.organizationId && session.isNewView) {
          viewDispatch = await buildLinkViewDispatch(db, {
            ...linkViewEventArgs(link.organizationId, link, {
              viewer: {
                id: viewer?.id ?? null,
                email: email || null,
                name: name || null,
              },
              agreementAccepted: null,
            }),
            eventIdSeed: `link-viewed:${session.viewId}`,
          });
        }
      }
      if (!newView) {
        const gated = await createGatedDocumentView({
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
          assetToken,
          viewDataRoomId,
          viewType,
          finalDocumentId,
        });
        newView = gated.newView;
        isNewView = gated.isNewView;
        isDownloadOnly = gated.isDownloadOnly;
        isRoomSessionView = gated.isRoomSessionView;
        assetToken = gated.assetToken;
        viewDispatch = gated.viewDispatch;
      }
      assetToken = scheduleViewEffects({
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
        assetToken,
        viewDataRoomId,
        viewType,
        versionNumber,
        documentVersionId: docVersionId,
        viewDispatch,
      });
    }
    // Reused views still need a token so page/image endpoints skip DB lookups.
    if (!isPreview && !assetToken && newView?.id) {
      assetToken = createViewAssetToken({
        linkId,
        viewId: newView.id,
        documentId,
        versionId: docVersionId,
        policyHash: policyHash(link),
      });
    }
    return finalizeViewResponse({
      request,
      link,
      linkId,
      documentId,
      requestDataRoomId,
      email,
      name,
      isPreview,
      isTeamMember,
      isDataroomDocument,
      roomSessionViewId: isRoomSessionView ? (newView?.id ?? null) : null,
      existingDataroomSession,
      previewToken,
      plainAuthToken,
      assetToken,
      newView,
      viewer,
      analyticsProof,
      canDownloadDocument,
      preloadedDocVersion,
      docVersionId,
    });
  } catch (error) {
    console.error(`Failed to record view for ${linkId}:`, error);
    return handleAndReturnError(error);
  }
}
