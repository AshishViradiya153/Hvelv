import "server-only";

import { hasDownloadPermission } from "./downloadPermission";

/** The row fields every team download door decides on. */
export type TeamRowFields = {
  organizationId: string;
  requesterType: string | null;
  requestedBy: string | null;
  scopeType: string | null;
  dataroomId: string | null;
  linkId: string | null;
};

export type TeamRowActor = {
  organizationId: string;
  userId: string;
  scope: "ALL" | "SHARED";
  role?: "owner" | "admin" | "member" | undefined;
  /** API-key narrowing; absent for session actors. */
  dataroomIds?: readonly string[] | null | undefined;
  linkIds?: readonly string[] | null | undefined;
};

export type TeamRowDenial = "not_found" | "forbidden";

// The one row gate shared by the team download doors; room visibility stays
// the caller's check because it needs the actor's excluded rooms.
export function teamRowDenial(
  row: TeamRowFields | null,
  actor: TeamRowActor,
  opts?: {
    /** `?space=personal`: only the caller's own personal artifacts. */
    personalSpace?: boolean | undefined;
    /** Answer for the artifact's own permission (contacts = analytics). */
    requirePermission?: boolean | undefined;
    /** Room-narrowed keys may still read their own personal rows. */
    allowRoomlessPersonal?: boolean | undefined;
  },
): TeamRowDenial | null {
  if (!row || row.organizationId !== actor.organizationId) return "not_found";
  // Viewer jobs never appear on a team door.
  if (row.requesterType === "VIEWER") return "not_found";

  const isOwn = row.requestedBy === actor.userId;
  const isPersonal = (row.scopeType ?? "").startsWith("PERSONAL");

  if (opts?.personalSpace) {
    // The personal path is exempt from the route permission, so it must
    // resolve to the caller's own PERSONAL artifact only: a room-attached
    // row is an org artifact even when its scope text says PERSONAL.
    return isPersonal && isOwn && row.dataroomId === null ? null : "not_found";
  }
  if (actor.dataroomIds) {
    const allowed = row.dataroomId
      ? actor.dataroomIds.includes(row.dataroomId)
      : opts?.allowRoomlessPersonal === isOwn && isPersonal;
    if (!allowed) return "not_found";
  }
  if (
    opts?.requirePermission &&
    actor.role &&
    !hasDownloadPermission(actor.role, row.scopeType)
  ) {
    return "forbidden";
  }
  return null;
}
