import { defined } from "@/lib/defined";

import "server-only";

import type { NextRequest } from "next/server";

import type { Session } from "@/features/auth";
import { getServerSession } from "@/features/auth/server";
import {
  DATAROOM_SESSION_COOKIE,
  getDataroomSession,
} from "@/features/datarooms/server";
import {
  COLLECT_SESSION_COOKIE,
  getCollectSession,
} from "@/features/sharing/server";
import {
  policyOk,
  readLinkSession,
  viewerLinkAllowed,
} from "@/features/viewer/server/session/resolveSession";
import type {
  UploadLink,
  UploadVisitor,
} from "@/features/viewer/server/session/uploadVisitor";
import { resolveViewViewer } from "@/features/viewer/server/view/analytics/viewViewer";
import { isCollectSessionReady } from "@/features/viewer/shared/session/match.ts";

export async function resolveUploadVisitor(opts: {
  request: NextRequest;
  link: UploadLink;
  workspaceSession?: Session | null | undefined;
}): Promise<UploadVisitor> {
  const { request, link } = opts;
  const workspaceSession =
    opts.workspaceSession !== undefined
      ? opts.workspaceSession
      : await getServerSession();
  if (link.linkType === "FILE_REQUEST_LINK") {
    const session = await readLinkSession({
      request,
      cookieName: COLLECT_SESSION_COOKIE,
      getSession: getCollectSession,
      link: { id: link.id, organizationId: link.organizationId },
      ipMismatch: "log",
    });
    // A policy change (password, allow list, agreement) ends the session.
    if (
      !session ||
      !isCollectSessionReady(session) ||
      !policyOk(session, link)
    ) {
      return { email: null, viewerId: null, viewId: null };
    }
    const email = defined(session.email).trim();
    let viewerId = session.viewerId?.trim() || null;
    if (email && !viewerId) {
      const { viewer } = await resolveViewViewer({
        organizationId: link.organizationId,
        email,
        verified: false,
        session: workspaceSession,
        sessionViewerId: viewerId,
      });
      viewerId = viewer?.id ?? null;
    }
    if (!(await viewerLinkAllowed(link, viewerId))) {
      return { email: null, viewerId: null, viewId: null };
    }
    return {
      email,
      viewerId,
      viewId: defined(session.viewId).trim(),
    };
  }
  const session = await readLinkSession({
    request,
    cookieName: DATAROOM_SESSION_COOKIE,
    getSession: getDataroomSession,
    link: {
      id: link.id,
      organizationId: link.organizationId,
      dataRoomId: link.dataRoomId,
    },
    ipMismatch: "log",
  });
  if (!session || !policyOk(session, link)) {
    return { email: null, viewerId: null, viewId: null };
  }
  const email = session.email?.trim() || null;
  let viewerId = session.viewerId?.trim() || null;
  const viewId = session.viewId?.trim() || null;
  if (email && !viewerId) {
    // Attribution only: the room session may hold an email that was never
    // verified (email-protected links), so an upload adds no trust.
    const { viewer } = await resolveViewViewer({
      organizationId: link.organizationId,
      email,
      verified: false,
      session: workspaceSession,
      sessionViewerId: viewerId,
    });
    viewerId = viewer?.id ?? null;
  }
  if (!(await viewerLinkAllowed(link, viewerId))) {
    return { email: null, viewerId: null, viewId: null };
  }
  return { email, viewerId, viewId };
}
