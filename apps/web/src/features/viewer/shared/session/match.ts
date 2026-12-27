import type { SessionRecord } from "@/features/viewer/server/session";

type SessionAccessMismatch = "link" | "organization" | "ip" | "room";

export type SessionAccessOutcome =
  | { ok: true; ipChanged: boolean }
  | { ok: false; reason: SessionAccessMismatch };

export type SessionAccessOptions = {
  linkId?: string | null | undefined;
  organizationId?: string | null | undefined;
  clientIp?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  /** Viewer sessions resume across IP changes (mobile/NAT). */
  ipMismatch?: "reject" | "log" | undefined;
};

/** Single source of truth for session/link matches; returns a reason so callers can log the mismatch. */
export function sessionAccess(
  session: Pick<SessionRecord, "linkId" | "organizationId" | "ipAddress"> & {
    dataRoomId?: string | null | undefined;
  },
  opts: SessionAccessOptions,
): SessionAccessOutcome {
  if (opts.linkId != null && session.linkId !== opts.linkId) {
    return { ok: false, reason: "link" };
  }
  if (
    opts.organizationId != null &&
    session.organizationId !== opts.organizationId
  ) {
    return { ok: false, reason: "organization" };
  }
  let ipChanged = false;
  if (opts.clientIp != null && session.ipAddress !== opts.clientIp) {
    if (opts.ipMismatch !== "log") {
      return { ok: false, reason: "ip" };
    }
    ipChanged = true;
  }
  if (opts.dataRoomId != null && session.dataRoomId !== opts.dataRoomId) {
    return { ok: false, reason: "room" };
  }
  return { ok: true, ipChanged };
}

export function sessionMatchesAccess(
  session: Pick<SessionRecord, "linkId" | "organizationId" | "ipAddress"> & {
    dataRoomId?: string | undefined;
  },
  opts: SessionAccessOptions,
): boolean {
  const result = sessionAccess(session, opts);
  if (result.ok && result.ipChanged) {
    console.warn(`[session] IP changed for link ${session.linkId}`);
  }
  return result.ok;
}

export function isCollectSessionReady<
  T extends {
    email?: string | null | undefined;
    viewId?: string | null | undefined;
  },
>(
  session: T | null | undefined,
): session is T & { email: string; viewId: string } {
  return Boolean(session?.email?.trim() && session.viewId?.trim());
}
