import "server-only";

import { NextResponse } from "next/server";

import { db } from "@hvelv/db";
import { isEmailMatched } from "@hvelv/shared/lib/domain";

import {
  loadGroupAccessRow,
  materializeAllowListMembership,
  type DataroomGroupAccess,
} from "@/features/sharing/server";
import { defined } from "@/lib/defined";

export type { DataroomGroupAccess } from "@/features/sharing/server";
// Shared admission replays live in the sharing feature (fused with
// per-node enforcement); re-exported for existing gate callers.
export { groupAccessStillValid } from "@/features/sharing/server";

export type GroupAuth =
  | { ok: true; group: DataroomGroupAccess | null }
  | { ok: false; response: NextResponse };

function denied(message: string, status: 401 | 403 | 404): GroupAuth {
  return { ok: false, response: NextResponse.json({ message }, { status }) };
}

/** Group links admit members and allow-listed addresses verified by the
 * link's email gate. An unverified claim proves nothing and never matches. */
export async function authorizeDataroomGroup(opts: {
  audienceType: string | null | undefined;
  groupId: string | null | undefined;
  viewer: { id: string; verified: boolean } | null;
  isPreview: boolean;
  effectiveEmail: string | null;
  organizationId?: string | null | undefined;
}): Promise<GroupAuth> {
  const { audienceType, groupId, viewer, isPreview, effectiveEmail } = opts;
  if (audienceType !== "GROUP") return { ok: true, group: null };
  if (!groupId) return denied("Group not found.", 404);
  if (!opts.organizationId) return denied("Group not found.", 404);

  const groupRow = await loadGroupAccessRow(groupId, opts.organizationId);
  if (!groupRow || groupRow.archivedAt) return denied("Group not found.", 404);

  const group: DataroomGroupAccess = {
    name: groupRow.name,
    allowForEveryone: groupRow.allowForEveryone,
    enableAllowList: groupRow.enableAllowList,
    allowList: groupRow.allowList,
  };
  if (isPreview || group.allowForEveryone) return { ok: true, group };
  if (viewer?.verified !== true) {
    return denied("You must be authenticated to access this content.", 401);
  }

  const onAllowList =
    group.enableAllowList &&
    Boolean(effectiveEmail) &&
    group.allowList.some((entry) =>
      isEmailMatched(defined(effectiveEmail), entry),
    );
  if (onAllowList) {
    await materializeAllowListMembership(groupId, defined(viewer).id);
    return { ok: true, group };
  }

  const isInGroup = await db.query.ViewerGroupMembership.findFirst({
    columns: { id: true },
    where: { groupId, viewerId: defined(viewer).id },
  });
  return isInGroup
    ? { ok: true, group }
    : denied("You don't have permission to access this content.", 403);
}
