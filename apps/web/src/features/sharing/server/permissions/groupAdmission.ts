import "server-only";

import { db } from "@hvelv/db";
import { ViewerGroupMembership } from "@hvelv/db/schema";
import { isEmailMatched } from "@hvelv/shared/lib/domain";

export type DataroomGroupAccess = {
  name: string;
  allowForEveryone: boolean;
  enableAllowList: boolean;
  allowList: string[];
};

export async function loadGroupAccessRow(
  groupId: string,
  organizationId: string,
): Promise<(DataroomGroupAccess & { archivedAt: Date | null }) | null> {
  const row = await db.query.ViewerGroup.findFirst({
    columns: {
      name: true,
      allowForEveryone: true,
      enableAllowList: true,
      allowList: true,
      archivedAt: true,
    },
    // Always org-scoped: a foreign group id must never confer access.
    where: { id: groupId, organizationId },
  });
  if (!row) return null;
  return { ...row, allowList: row.allowList ?? [] };
}

/** Idempotently insert the membership row for an allow-list-admitted
 *  verified viewer. Best-effort: gate admission does not depend on it. */
export async function materializeAllowListMembership(
  groupId: string,
  viewerId: string,
): Promise<void> {
  try {
    await db
      .insert(ViewerGroupMembership)
      .values({ groupId, viewerId })
      .onConflictDoNothing();
  } catch (error) {
    console.error("[groups] allow-list materialization failed", {
      groupId,
      viewerId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/** Replay the entry decision against live state: removed members lose access on the next
 *  check, not at cookie expiry. Shared by the viewer gate and the
 *  document-enforcement resolver so admission and per-node perms fuse. */
export async function groupAccessStillValid(opts: {
  audienceType: string | null | undefined;
  groupId: string | null | undefined;
  viewerId: string | null;
  organizationId?: string | null | undefined;
}): Promise<boolean> {
  if (opts.audienceType !== "GROUP") return true;
  if (!opts.groupId) return false;
  if (!opts.organizationId) return false;
  const groupRow = await loadGroupAccessRow(opts.groupId, opts.organizationId);
  if (!groupRow || groupRow.archivedAt) return false;
  if (groupRow.allowForEveryone) return true;
  if (!opts.viewerId) return false;
  const viewer = await db.query.Viewer.findFirst({
    columns: { id: true, email: true, verified: true },
    where: { id: opts.viewerId, organizationId: opts.organizationId },
  });
  if (!viewer?.verified) return false;
  if (
    groupRow.enableAllowList &&
    groupRow.allowList.some((entry) => isEmailMatched(viewer.email, entry))
  ) {
    await materializeAllowListMembership(opts.groupId, viewer.id);
    return true;
  }
  const membership = await db.query.ViewerGroupMembership.findFirst({
    columns: { id: true },
    where: { groupId: opts.groupId, viewerId: viewer.id },
  });
  return Boolean(membership);
}
