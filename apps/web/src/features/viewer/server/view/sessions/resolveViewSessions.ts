import { defined } from "@/lib/defined";

import "server-only";

import type { NextRequest } from "next/server";

import { featureAllowed } from "@/features/billing/server";
import {
  DATAROOM_SESSION_COOKIE,
  getDataroomSession,
} from "@/features/datarooms/server";
import {
  COLLECT_SESSION_COOKIE,
  getCollectSession,
} from "@/features/sharing/server";
import {
  applySessionIdentity,
  policyOk,
  requestClientIp,
  resolveSession,
} from "@/features/viewer/server/session/resolveSession";
import type { DocumentViewLink } from "@/features/viewer/server/view/links/loads/loadDocumentViewLink";
import { guardSession } from "@/lib/api/viewGuards";

export type ViewSessions = {
  isDataroomDocument: string | false | null | undefined;
  isCollectAuth: boolean;
  existingDataroomSession: Awaited<
    ReturnType<typeof getDataroomSession>
  > | null;
  collectSession: Awaited<ReturnType<typeof getCollectSession>> | null;
  clientIp: string;
  email: string | undefined;
  isEmailVerified: boolean;
};
export async function resolveViewSessions(opts: {
  request: NextRequest;
  link: DocumentViewLink;
  linkId: string;
  documentId: string | null | undefined;
  requestDataRoomId: string | null | undefined;
  previewToken: string | null | undefined;
  shouldBindSessionEmail: boolean;
  email: string | undefined;
  isEmailVerified: boolean;
}): Promise<ViewSessions> {
  const {
    request,
    link,
    linkId,
    documentId,
    requestDataRoomId,
    previewToken,
    shouldBindSessionEmail,
  } = opts;
  let email = opts.email;
  let isEmailVerified = opts.isEmailVerified;
  const isDataroomDocument = requestDataRoomId && documentId;
  const isCollectAuth = link.linkType === "FILE_REQUEST_LINK" && !documentId;
  let existingDataroomSession = null as Awaited<
    ReturnType<typeof getDataroomSession>
  > | null;
  let collectSession = null as Awaited<
    ReturnType<typeof getCollectSession>
  > | null;
  const clientIp = requestClientIp(request.headers);
  if (isDataroomDocument && !previewToken) {
    existingDataroomSession = await resolveSession({
      request,
      cookieName: DATAROOM_SESSION_COOKIE,
      getById: getDataroomSession,
      guard: (session, logContext) =>
        guardSession(session, {
          clientIp,
          requestDataRoomId,
          logContext,
          expectedLinkId: linkId,
          organizationId: link.organizationId,
          ipMismatch: "log",
        }),
    });
    if (existingDataroomSession && !policyOk(existingDataroomSession, link)) {
      existingDataroomSession = null;
    }
    if (
      existingDataroomSession &&
      existingDataroomSession.linkId === linkId &&
      existingDataroomSession.dataRoomId === requestDataRoomId &&
      shouldBindSessionEmail
    ) {
      const identity = await applySessionIdentity({
        session: existingDataroomSession,
        organizationId: defined(link.organizationId),
        email,
        isEmailVerified,
      });
      email = identity.email ?? email;
      isEmailVerified = identity.isEmailVerified;
    }
  }
  if (isCollectAuth && !previewToken) {
    collectSession = await resolveSession({
      request,
      cookieName: COLLECT_SESSION_COOKIE,
      getById: getCollectSession,
      guard: (session, logContext) =>
        guardSession(session, {
          clientIp,
          logContext,
          expectedLinkId: linkId,
          organizationId: link.organizationId,
          ipMismatch: "log",
        }),
    });
    if (collectSession && !policyOk(collectSession, link)) {
      collectSession = null;
    }
    if (
      collectSession &&
      collectSession.linkId === linkId &&
      shouldBindSessionEmail
    ) {
      const identity = await applySessionIdentity({
        session: collectSession,
        organizationId: defined(link.organizationId),
        email,
        isEmailVerified,
      });
      email = identity.email ?? email;
      isEmailVerified = identity.isEmailVerified;
    }
  }
  // Plan loss below Business revokes agreement-gated resumes too: nulling
  // the sessions forces the fresh gate, which fails closed (403).
  if (
    (existingDataroomSession || collectSession) &&
    link.enableAgreement &&
    link.agreementDocumentId &&
    link.organizationId &&
    !(await featureAllowed(link.organizationId, "oneClickNda"))
  ) {
    existingDataroomSession = null;
    collectSession = null;
  }

  return {
    isDataroomDocument,
    isCollectAuth,
    existingDataroomSession,
    collectSession,
    clientIp,
    email,
    isEmailVerified,
  };
}
