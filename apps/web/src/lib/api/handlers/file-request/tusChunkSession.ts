import "server-only";

import { ERRORS } from "@tus/utils";

import {
  DATAROOM_SESSION_COOKIE,
  getDataroomSession,
} from "@/features/datarooms/server/rooms/session";
import {
  COLLECT_SESSION_COOKIE,
  getCollectSession,
} from "@/features/sharing/server/file-requests/sessions/session";
import { type TusPendingContext } from "@/features/sharing/server/file-requests/uploads/tusPending";
import { throwTusError } from "@/lib/tusErrors";

const COLLECT_COOKIE_RE = new RegExp(
  `(?:^|;\\s*)${COLLECT_SESSION_COOKIE}=([^;]+)`,
);
const DATAROOM_COOKIE_RE = new RegExp(
  `(?:^|;\\s*)${DATAROOM_SESSION_COOKIE}=([^;]+)`,
);

function cookieSessionId(
  headers: Headers,
  pattern: RegExp,
): string | undefined {
  const raw = headers
    .get("cookie")
    ?.match(pattern)?.[1]
    ?.trim()
    .replace(/^"(.*)"$/, "$1");
  if (!raw) return undefined;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** Bound chunk ops (PATCH/HEAD/DELETE) to the pending upload's viewer. */
export async function assertChunkSession(
  headers: Headers,
  pending: TusPendingContext,
  linkId: string,
): Promise<void> {
  // Fail closed: without a viewer there is nothing to bind the unguessable
  // upload URL to, and URL secrecy alone is not an authorization boundary.
  if (!pending.viewerId) throwTusError(ERRORS.FILE_NOT_FOUND);
  const collectId = cookieSessionId(headers, COLLECT_COOKIE_RE);
  const dataroomId = cookieSessionId(headers, DATAROOM_COOKIE_RE);
  const [collectSession, dataroomSession] = await Promise.all([
    collectId ? getCollectSession(collectId) : null,
    dataroomId ? getDataroomSession(dataroomId) : null,
  ]);
  // Prefer the view id when the pending upload carries one; older entries
  // without it still bind on the viewer the session was minted for.
  const sessionMatches = (session: {
    viewId?: string | null | undefined;
    viewerId?: string | null | undefined;
  }): boolean =>
    pending.viewId
      ? session.viewId === pending.viewId
      : session.viewerId === pending.viewerId;
  const collectMatches =
    collectSession !== null &&
    sessionMatches(collectSession) &&
    collectSession.linkId === linkId;
  const dataroomMatches =
    dataroomSession !== null &&
    sessionMatches(dataroomSession) &&
    dataroomSession.linkId === linkId;
  if (!collectMatches && !dataroomMatches) throwTusError(ERRORS.FILE_NOT_FOUND);
}
