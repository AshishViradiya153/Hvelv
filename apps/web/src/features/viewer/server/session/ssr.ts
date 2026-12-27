import "server-only";

import {
  DATAROOM_SESSION_COOKIE,
  getDataroomSession,
} from "@/features/datarooms/server";
import {
  COLLECT_SESSION_COOKIE,
  getCollectSession,
} from "@/features/sharing/server";
import type { SessionSummary } from "@/features/viewer/server/session";
import {
  policyOk,
  requestClientIp,
  type LinkPolicy,
} from "@/features/viewer/server/session/resolveSession";
import { sessionMatchesAccess } from "@/features/viewer/shared/session/match.ts";

function toSummary(session: {
  sessionId: string;
  email?: string | undefined;
  viewId?: string | undefined;
  viewerId?: string | undefined;
}): SessionSummary {
  return {
    sessionId: session.sessionId,
    email: session.email,
    viewId: session.viewId,
    viewerId: session.viewerId,
  };
}

type SsrRequest = {
  headers: Headers;
  cookieStore: Awaited<ReturnType<typeof import("next/headers").cookies>>;
};

async function loadFromCookie<
  T extends {
    sessionId: string;
    linkId: string;
    ipAddress: string;
    organizationId: string;
    dataRoomId?: string | undefined;
    policyHash?: string | undefined;
  },
>(args: {
  request: SsrRequest;
  cookieName: string;
  linkId: string;
  organizationId?: string | null | undefined;
  getSession: (sessionId: string) => Promise<T | null>;
  dataRoomId?: string | null | undefined;
  accessPolicy?: LinkPolicy | undefined;
  ipMismatch?: "reject" | "log" | undefined;
}): Promise<SessionSummary | null> {
  const sessionId = args.request.cookieStore.get(args.cookieName)?.value;
  if (!sessionId) return null;
  if (!args.organizationId) return null;

  const clientIp = requestClientIp(args.request.headers);
  const session = await args.getSession(sessionId);
  if (!session) return null;

  if (
    !sessionMatchesAccess(session, {
      linkId: args.linkId,
      organizationId: args.organizationId,
      clientIp,
      dataRoomId: args.dataRoomId,
      ipMismatch: args.ipMismatch,
    })
  ) {
    return null;
  }

  if (args.accessPolicy && !policyOk(session, args.accessPolicy)) {
    return null;
  }

  return toSummary(session);
}

export async function loadDataroomSession(
  link: {
    id: string;
    dataRoomId: string | null;
    organizationId?: string | null | undefined;
  } & LinkPolicy,
  request?: SsrRequest,
): Promise<SessionSummary | null> {
  if (!link.dataRoomId || !request) return null;

  try {
    return await loadFromCookie({
      request,
      cookieName: DATAROOM_SESSION_COOKIE,
      linkId: link.id,
      organizationId: link.organizationId,
      getSession: getDataroomSession,
      dataRoomId: link.dataRoomId,
      accessPolicy: link,
      ipMismatch: "log",
    });
  } catch (error) {
    console.error("Failed to check dataroom session:", error);
    return null;
  }
}

export async function loadFileRequestSession(
  link: { id: string; organizationId?: string | null | undefined } & LinkPolicy,
  request?: SsrRequest,
): Promise<SessionSummary | null> {
  if (!request) return null;
  if (!link.organizationId) return null;

  try {
    return await loadFromCookie({
      request,
      cookieName: COLLECT_SESSION_COOKIE,
      linkId: link.id,
      organizationId: link.organizationId,
      getSession: getCollectSession,
      accessPolicy: link,
      ipMismatch: "log",
    });
  } catch (error) {
    console.error("Failed to check collect session:", error);
    return null;
  }
}
