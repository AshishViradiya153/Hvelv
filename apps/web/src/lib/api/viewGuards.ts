import { createHash } from "node:crypto";

import "server-only";

import { sessionAccess } from "@/features/viewer/shared/session/match";
import { ApiError } from "@/lib/api/errors";

export type LinkGate = {
  linkType: string;
  dataRoomId: string | null;
  documentId: string | null;
};
export function guardDataroomScope(
  link: Pick<LinkGate, "linkType" | "dataRoomId">,
  requestDataRoomId: string | null | undefined,
): void {
  if (link.linkType === "DATAROOM_LINK") {
    if (requestDataRoomId && !link.dataRoomId) {
      throw new ApiError({
        code: "forbidden",
        message: "Invalid dataroom for this link.",
      });
    }
    if (
      requestDataRoomId &&
      link.dataRoomId &&
      requestDataRoomId !== link.dataRoomId
    ) {
      throw new ApiError({
        code: "forbidden",
        message: "Invalid dataroom for this link.",
      });
    }
    return;
  }
  if (link.linkType === "FILE_REQUEST_LINK") {
    // Upload destination dataroom is not a view scope for collect links.
    return;
  }
  if (requestDataRoomId) {
    throw new ApiError({ code: "bad_request", message: "Invalid request." });
  }
}
/** Room documents are placement-checked downstream; a document link opens only its own document. */
export function guardDocId(
  link: LinkGate,
  documentId: string | null | undefined,
): void {
  if (!documentId) return;
  if (link.linkType === "FILE_REQUEST_LINK") return;
  if (link.linkType === "DATAROOM_LINK") {
    if (!link.dataRoomId) {
      throw new ApiError({
        code: "forbidden",
        message: "Document does not match this link.",
      });
    }
    return;
  }
  if (!link.documentId || documentId !== link.documentId) {
    throw new ApiError({
      code: "forbidden",
      message: "Document does not match this link.",
    });
  }
}
type GuardedSession = {
  linkId: string;
  organizationId: string;
  ipAddress: string;
  dataRoomId?: string | null | undefined;
};

// An IP change is logged, not rejected: viewports roam and the session cookie is the credential.
export function guardSession<T extends GuardedSession>(
  session: T | null,
  opts: {
    clientIp: string;
    requestDataRoomId?: string | null | undefined;
    organizationId?: string | null | undefined;
    logContext: string;
    logChannel?: string | undefined;
    expectedLinkId?: string | undefined;
    ipMismatch?: "reject" | "log" | undefined;
  },
): T | null {
  if (!session) return null;
  const { clientIp, logContext, logChannel = "view" } = opts;
  // Never log raw session ids: log a short digest prefix instead.
  const safeLogContext = createHash("sha256")
    .update(logContext)
    .digest("hex")
    .slice(0, 12);
  const access = sessionAccess(session, {
    linkId: opts.expectedLinkId,
    organizationId: opts.organizationId,
    clientIp,
    dataRoomId: opts.requestDataRoomId,
    ipMismatch: opts.ipMismatch,
  });
  if (access.ok) {
    if (access.ipChanged) {
      console.warn(
        `[${logChannel}] IP mismatch for session ${safeLogContext}: expected ${session.ipAddress}, got ${clientIp}`,
      );
    }
    return session;
  }
  const expected = {
    link: opts.expectedLinkId,
    organization: opts.organizationId,
    room: opts.requestDataRoomId,
    ip: clientIp,
  }[access.reason];
  const observed = {
    link: session.linkId,
    organization: session.organizationId,
    room: session.dataRoomId,
    ip: session.ipAddress,
  }[access.reason];
  console.warn(
    `[${logChannel}] ${access.reason} mismatch for session ${safeLogContext}: expected ${expected}, got ${observed}`,
  );
  return null;
}
