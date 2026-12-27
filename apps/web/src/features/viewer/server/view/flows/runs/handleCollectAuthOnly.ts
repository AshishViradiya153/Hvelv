import { recordAgreementAcceptanceRecord } from "@/features/viewer/server/view/flows/runs/recordAgreementAcceptance";
import { defined } from "@/lib/defined";

import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { waitUntil } from "@vercel/functions";

import { db, eq, sql } from "@hvelv/db";
import { Link, View, Viewer } from "@hvelv/db/schema";

import {
  grantRoomVisit,
  recordViewMetadata,
  verificationLedger,
} from "@/features/analytics/server";
import { emit, notifyAgreementAccepted } from "@/features/notifications/server";
import { destRoomId } from "@/features/sharing";
import {
  createCollectSession,
  getCollectSession,
  markViewed,
  setCollectSessionCookie,
  updateCollectSession,
  type CollectSession,
} from "@/features/sharing/server";
import {
  loadLinkPolicy,
  policyHash,
  policyOk,
} from "@/features/viewer/server/session/resolveSession";
import type {
  AgreementAcceptanceMetadata,
  InsertedAgreementAcceptance,
} from "@/features/viewer/server/utils/tokens/agreementAcceptance";
import { setVftCookie } from "@/features/viewer/server/utils/tokens/vftCookie";
import { setAnalyticsProofCookie } from "@/features/viewer/server/utils/tracking/analyticsProof";
import { resolveViewViewer } from "@/features/viewer/server/view/analytics/viewViewer";
import { bumpViewCounts } from "@/features/viewer/server/view/analytics/visitCounters";
import { groupAccessStillValid } from "@/features/viewer/server/view/auth/gate/authorizeDataroomGroup";
import {
  clearVisitCredentials,
  ensurePreviewCookie,
  syncPreviewCookie,
} from "@/features/viewer/server/view/links/access/linkPreviewCookie";
import type { DocumentViewLink } from "@/features/viewer/server/view/links/loads/loadDocumentViewLink";
import { isCollectSessionReady } from "@/features/viewer/shared/session/match.ts";
import { linkAgreementDocumentId } from "@/features/viewer/shared/view/links/access/linkAccess";
import { ApiError } from "@/lib/api/errors";
import { isPartitionedEmbedContext } from "@/lib/api/httpOnlyCookie";
import { auditCollectRoomOpened } from "@/lib/audit/collectViewerAudit";
import { auditAgreed } from "@/lib/audit/dataroomViewerAudit";
import { isUniqueViolation } from "@/lib/db/pgDriverError";
import { notifyCollect } from "@/lib/emails/notifyCollect";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { emitWebhook } from "@/lib/webhooks/emit";
import {
  buildLinkViewDispatch,
  emitLinkView,
  linkViewEventArgs,
} from "@/lib/webhooks/emitOperations";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

type AuthSession = Parameters<typeof resolveViewViewer>[0]["session"];
type DataroomSess = {
  sessionId: string;
} | null;
function collectSessionFailed() {
  return NextResponse.json(
    {
      message: "Could not establish collect session. Please try again.",
      code: "SESSION_CREATE_FAILED",
    },
    { status: 401 },
  );
}
export async function handleCollectAuthOnly(opts: {
  request: NextRequest;
  link: DocumentViewLink;
  linkId: string;
  email: string | undefined;
  name: string | undefined;
  isEmailVerified: boolean;
  isPreview: boolean;
  authSession: AuthSession;
  collectSession: CollectSession | null;
  existingDataroomSession: DataroomSess;
  clientIp: string;
  code: string | null | undefined;
  bodyToken: string | null | undefined;
  password: string | null | undefined;
  previewToken: string | null | undefined;
  agreementAcceptance: AgreementAcceptanceMetadata | null;
  plainAuthToken: string | null;
}): Promise<NextResponse> {
  const {
    request,
    link,
    linkId,
    email,
    name,
    isEmailVerified,
    isPreview,
    authSession,
    collectSession,
    existingDataroomSession,
    clientIp,
    code,
    bodyToken,
    password,
    previewToken,
    agreementAcceptance,
  } = opts;
  const agreementDocumentId = linkAgreementDocumentId(link);
  const plainAuthToken = isPreview ? null : opts.plainAuthToken;
  const organizationId = link.organizationId;
  const roomId = destRoomId(link.dataRoomId);
  if (!organizationId) {
    return NextResponse.json(
      { message: "Invalid link configuration." },
      { status: 400 },
    );
  }
  // Resume only with live group + policy-hash rechecks (incl. agreement
  // version): swaps/removals since mint must re-authenticate below.
  const freshPolicy =
    collectSession && link.linkType === "FILE_REQUEST_LINK"
      ? await loadLinkPolicy(linkId, organizationId)
      : null;
  const collectSessionPolicyOk = Boolean(
    collectSession && freshPolicy && policyOk(collectSession, freshPolicy),
  );
  if (
    link.linkType === "FILE_REQUEST_LINK" &&
    collectSession &&
    collectSession.linkId === linkId &&
    isCollectSessionReady(collectSession) &&
    collectSessionPolicyOk &&
    !code &&
    !bodyToken &&
    !password &&
    !previewToken &&
    !isPreview &&
    (await groupAccessStillValid({
      audienceType: link.audienceType,
      groupId: link.groupId,
      viewerId: collectSession.viewerId ?? null,
      organizationId,
    }))
  ) {
    const response = NextResponse.json({
      message: "Authentication successful.",
      viewId: collectSession.viewId,
      viewerId: collectSession.viewerId ?? null,
      viewerEmail: collectSession.email,
      sessionId: collectSession.sessionId,
    });
    setCollectSessionCookie(response, collectSession, {
      partitioned: isPartitionedEmbedContext(request),
    });
    syncPreviewCookie(response, linkId, false);
    return response;
  }
  const emitOpenWebhook =
    !isPreview &&
    (link.linkType === "FILE_REQUEST_LINK"
      ? !isCollectSessionReady(collectSession)
      : link.linkType !== "DATAROOM_LINK" || !existingDataroomSession);
  let authView: {
    id: string;
    viewerId: string | null;
    viewerEmail: string | null;
  } | null = null;
  const collectEffects: {
    dispatch: Dispatch | null;
    acceptance: InsertedAgreementAcceptance | null;
  } = { dispatch: null, acceptance: null };
  let collectSessionId: string | null = null;
  let readyCollectSession = collectSession;
  if (link.linkType === "FILE_REQUEST_LINK" && !isPreview) {
    const normalizedEmail = email?.trim().toLowerCase() || null;
    if (!normalizedEmail) {
      return NextResponse.json(
        {
          message: "Email is required.",
          code: "AUTH_EMAIL_REQUIRED",
        },
        { status: 400 },
      );
    }
    let viewerId: string | null = null;
    let viewerIsInternal = false;
    try {
      const resolved = await resolveViewViewer({
        organizationId,
        email: normalizedEmail,
        verified: isEmailVerified,
        session: authSession,
      });
      viewerId = resolved.viewer?.id ?? null;
      viewerIsInternal = resolved.isInternal;
    } catch (error) {
      console.error("[collect] Failed to resolve viewer during auth:", error);
    }
    if (isCollectSessionReady(collectSession) && collectSessionPolicyOk) {
      // A session only vouches for the email it owns; rebinding needs proof.
      const sessionEmail = collectSession.email.trim().toLowerCase();
      const emailChanged = normalizedEmail !== sessionEmail;
      if (emailChanged && !isEmailVerified) {
        return NextResponse.json(
          {
            message: "Verify the new email address to continue.",
            code: "AUTH_EMAIL_MISMATCH",
          },
          { status: 403 },
        );
      }
      // Fallthrough reuse must recheck GROUP membership live, exactly like
      // the resume shortcut above: a removed member must not ride an
      // already-ready collect session back to "authenticated".
      const reuseViewerId = emailChanged
        ? viewerId
        : (collectSession.viewerId ?? viewerId ?? null);
      if (
        !(await groupAccessStillValid({
          audienceType: link.audienceType,
          groupId: link.groupId,
          viewerId: reuseViewerId,
          organizationId,
        }))
      ) {
        return NextResponse.json(
          { message: "You don't have permission to access this content." },
          { status: 403 },
        );
      }
      authView = {
        id: collectSession.viewId,
        viewerId: reuseViewerId,
        viewerEmail: normalizedEmail,
      };
      collectSessionId = collectSession.sessionId;
    } else {
      const createdView = await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(View)
          .values({
            linkId,
            organizationId,
            viewerEmail: normalizedEmail,
            viewerName: name || null,
            verified: isEmailVerified,
            viewType: "FILE_REQUEST_VIEW",
            viewerId: viewerId ?? undefined,
            dataRoomId: roomId,
            verificationSyncedAt: verificationLedger({
              dataroomId: roomId,
              verified: isEmailVerified,
            }),
          })
          .returning({
            id: View.id,
            viewerId: View.viewerId,
            viewerEmail: View.viewerEmail,
            viewedAt: View.viewedAt,
          });
        if (!created) {
          throw new ApiError({
            code: "internal_server_error",
            message: "Failed to create collect view",
          });
        }
        await bumpViewCounts(tx, {
          linkId,
          viewerId,
          viewType: "FILE_REQUEST_VIEW",
        });
        const agreementDocumentId = linkAgreementDocumentId(link);
        let insertedAcceptance: InsertedAgreementAcceptance | null = null;
        if (agreementAcceptance) {
          insertedAcceptance = await recordAgreementAcceptanceRecord({
            tx,
            viewId: created.id,
            organizationId: link.organizationId,
            agreementDocumentId,
            acceptance: agreementAcceptance,
            emitWebhookNow: false,
          });
        }
        // Same gate as the effect layer: an inserted-but-unenqueued row
        // would still be relayed by the sweeper.
        const dispatch =
          emitOpenWebhook && link.organizationId
            ? await buildLinkViewDispatch(
                tx,
                linkViewEventArgs(link.organizationId, link, {
                  dataroomId: roomId,
                  viewer: {
                    id: created.viewerId ?? null,
                    email:
                      insertedAcceptance?.viewerEmail ?? email?.trim() ?? null,
                    name: name || null,
                  },
                  agreementAccepted: Boolean(insertedAcceptance),
                }),
              )
            : null;
        return {
          view: created,
          dispatch,
          agreementAcceptance: insertedAcceptance,
        };
      });
      authView = {
        id: createdView.view.id,
        viewerId: createdView.view.viewerId ?? null,
        viewerEmail: createdView.view.viewerEmail ?? normalizedEmail,
      };
      collectEffects.dispatch = createdView.dispatch;
      collectEffects.acceptance = createdView.agreementAcceptance;
      grantRoomVisit({
        id: createdView.view.id,
        organizationId,
        dataRoomId: roomId,
        viewedAt: createdView.view.viewedAt,
        verified: isEmailVerified,
      });
      // The view row + counters committed above; if the collect session
      // cannot be created/updated now, compensate (delete the view, roll
      // back the bumps) or a client retry inserts a duplicate view.
      const createdViewId = authView.id;
      const createdViewerId = authView.viewerId;
      const compensateCreatedView = async (): Promise<void> => {
        // Never cascade away a recorded acceptance: keep the view as an
        // orphan. A duplicate view on retry is the lesser evil.
        if (collectEffects.acceptance) return;
        await db
          .transaction(async (tx) => {
            await tx.delete(View).where(eq(View.id, createdViewId));
            await tx
              .update(Link)
              .set({
                viewsCount: sql`GREATEST(${Link.viewsCount} - 1, 0)`,
              })
              .where(eq(Link.id, linkId));
            if (createdViewerId) {
              await tx
                .update(Viewer)
                .set({
                  viewsCount: sql`GREATEST(${Viewer.viewsCount} - 1, 0)`,
                })
                .where(eq(Viewer.id, createdViewerId));
            }
          })
          .catch((error: unknown) => {
            console.error(
              "[collect] Failed to compensate orphaned view:",
              error,
            );
          });
      };
      if (collectSession) {
        // Swapped mid-request: only a just-recorded acceptance can satisfy
        // the new policy; otherwise re-stamping would bless unaccepted terms.
        if (!collectSessionPolicyOk && !collectEffects.acceptance) {
          await compensateCreatedView();
          return collectSessionFailed();
        }
        const refreshedPolicyHash = freshPolicy
          ? policyHash(freshPolicy)
          : collectSession.policyHash;
        const updated = await updateCollectSession(collectSession.sessionId, {
          viewId: authView.id,
          viewerId: authView.viewerId ?? undefined,
          email: normalizedEmail,
          policyHash: refreshedPolicyHash,
        });
        if (!updated) {
          await compensateCreatedView();
          return collectSessionFailed();
        }
        collectSessionId = collectSession.sessionId;
        readyCollectSession = {
          ...collectSession,
          viewId: authView.id,
          viewerId: authView.viewerId ?? undefined,
          email: normalizedEmail,
          policyHash: refreshedPolicyHash,
        };
      } else {
        collectSessionId = await createCollectSession({
          linkId,
          ipAddress: clientIp,
          organizationId,
          email: normalizedEmail,
          viewerId: authView.viewerId ?? undefined,
          viewId: authView.id,
          policyHash: policyHash(link),
        });
        if (!collectSessionId) {
          await compensateCreatedView();
          return collectSessionFailed();
        }
        readyCollectSession = await getCollectSession(collectSessionId);
      }
    }
    if (!isCollectSessionReady(readyCollectSession) || !collectSessionId) {
      return collectSessionFailed();
    }
    // Session secured: emit webhook+audit now (earlier emission would
    // claim acceptances that session-failure compensation deletes).
    if (collectEffects.acceptance && link.organizationId) {
      const deferredAcceptance = collectEffects.acceptance;
      await emitWebhook({
        tx: db,
        organizationId: link.organizationId,
        operation: { object: "agreement", action: "accepted" },
        eventIdSeed: `agreement-accepted:${deferredAcceptance.jti}`,
        record: {
          organization_id: link.organizationId,
          agreement: {
            id: defined(agreementDocumentId),
            document_id: defined(agreementDocumentId),
          },
          viewer: {
            email: deferredAcceptance.viewerEmail,
            name: deferredAcceptance.viewerName,
          },
          view: { id: authView.id },
        },
      }).catch((error: unknown) => {
        if (!isUniqueViolation(error)) throw error;
      });
      if (!deferredAcceptance.replayed) {
        auditAgreed({
          organizationId,
          roomId: roomId ?? "",
          linkId,
          groupId: link.groupId ?? undefined,
          isInternal: viewerIsInternal,
          viewId: authView.id,
          actor: {
            id: authView.viewerId ?? undefined,
            email: deferredAcceptance.viewerEmail,
            name: name || null,
          },
          doc: {
            id: defined(agreementDocumentId),
            name: link.agreementDocument?.name ?? null,
          },
          req: request,
        });
      }
    }
    if (!collectSession?.viewId || authView.id !== collectSession.viewId) {
      auditCollectRoomOpened({
        organizationId,
        linkId,
        dataRoomId: roomId,
        linkName: link.name,
        groupId: link.groupId ?? undefined,
        viewId: authView.id,
        viewer: {
          id: authView.viewerId ?? "anonymous",
          email: normalizedEmail,
          name: name || null,
        },
        isInternal: viewerIsInternal,
        req: request,
      });
      const snapshotHeaders = new Headers(request.headers);
      const acceptedViewId = authView.id;
      const acceptedViewerId = authView.viewerId;
      const acceptedViewerEmail = authView.viewerEmail;
      const insertedAcceptance = collectEffects.acceptance;
      waitUntil(
        Promise.allSettled([
          markViewed({
            linkId,
            viewerEmail: email,
            viewedAt: new Date(),
            linkTypeContext: "FILE_REQUEST",
          }),
          recordViewMetadata({
            viewId: acceptedViewId,
            linkId,
            documentId: null,
            viewerId: acceptedViewerId ?? null,
            dataroomId: roomId,
            versionNumber: 1,
            headersList: snapshotHeaders,
          }),
          emit("collect:opened", () =>
            notifyCollect({
              linkId,
              organizationId,
              viewerId: acceptedViewerId ?? null,
              viewerEmail: acceptedViewerEmail ?? email?.trim() ?? null,
              viewerName: name || null,
              verified: isEmailVerified,
              occurredAt: new Date(),
            }),
          ),
          insertedAcceptance && !insertedAcceptance.replayed
            ? emit("agreement:accepted", () =>
                notifyAgreementAccepted({
                  organizationId,
                  linkId,
                  viewId: acceptedViewId,
                  agreementDocumentId: defined(agreementDocumentId),
                  dataRoomId: roomId,
                  viewerId: acceptedViewerId,
                  viewerEmail: insertedAcceptance.viewerEmail,
                  viewerName: name || null,
                }),
              )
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
  }
  if (collectEffects.dispatch) {
    enqueueWebhooks(link.organizationId, collectEffects.dispatch);
  } else if (emitOpenWebhook && link.organizationId) {
    // Session reuse or non-collect link: no view row, so emit post-commit.
    waitUntil(
      Promise.allSettled([
        emitLinkView({
          tx: db,
          // Session-reuse branch: dedupe on the existing view row id.
          ...(authView?.id
            ? { eventIdSeed: `link-viewed:${authView.id}` }
            : {}),
          ...linkViewEventArgs(link.organizationId, link, {
            dataroomId: roomId,
            viewer: {
              id: authView?.viewerId ?? null,
              email: email?.trim() || null,
              name: name || null,
            },
            agreementAccepted: false,
          }),
        }),
      ]).then((results) => {
        for (const result of results) {
          if (result.status === "rejected") {
            console.error("View side effect failed:", result.reason);
          }
        }
      }),
    );
  }
  if (link.linkType === "FILE_REQUEST_LINK" && !isPreview) {
    if (
      !authView ||
      !collectSessionId ||
      !isCollectSessionReady(readyCollectSession)
    ) {
      return collectSessionFailed();
    }
    const response = NextResponse.json({
      message: "Authentication successful.",
      viewId: authView.id,
      viewerId: authView.viewerId ?? null,
      viewerEmail: authView.viewerEmail,
      verificationToken: plainAuthToken ? true : undefined,
      sessionId: collectSessionId,
    });
    setAnalyticsProofCookie(
      response,
      {
        linkId,
        viewId: authView.id,
        viewerId: authView.viewerId ?? null,
        dataroomId: roomId,
        groupId: link.groupId ?? null,
        organizationId: link.organizationId,
        policyHash: policyHash(link),
      },
      { partitioned: isPartitionedEmbedContext(request) },
    );
    setCollectSessionCookie(response, readyCollectSession, {
      partitioned: isPartitionedEmbedContext(request),
    });
    if (plainAuthToken) {
      setVftCookie(response, linkId, plainAuthToken, {
        partitioned: isPartitionedEmbedContext(request),
      });
    }
    syncPreviewCookie(response, linkId, false);
    return response;
  }
  const response = NextResponse.json({
    message: "Authentication successful.",
    viewId: authView?.id ?? null,
    viewerId: authView?.viewerId ?? null,
    viewerEmail: authView?.viewerEmail ?? (email?.trim() || null),
    verificationToken: plainAuthToken ? true : undefined,
    sessionId: collectSessionId ?? undefined,
  });
  if (plainAuthToken) {
    setVftCookie(response, linkId, plainAuthToken, {
      partitioned: isPartitionedEmbedContext(request),
    });
  }
  if (isPreview) {
    clearVisitCredentials(response, linkId, {
      partitioned: isPartitionedEmbedContext(request),
    });
  }
  ensurePreviewCookie(
    response,
    request,
    linkId,
    isPreview,
    authSession?.user.id,
  );
  return response;
}
