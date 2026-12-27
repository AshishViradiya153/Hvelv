import "server-only";

import { db, eq } from "@hvelv/db";

import {
  dataroomAllowed,
  linkAllowed,
  type ApiActor,
} from "@/features/auth/server";
import { applyLinkPermissionDiff } from "@/features/sharing/server/permissions/applyDiff";
import { activeLinkPredicate } from "@/features/sharing/server/permissions/linkLiveness";
import { ApiError } from "@/lib/api/errors";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { andAll } from "@/lib/db/sqlPredicates";

// One row per content target: writers fan document grants across placements,
// readers see them aggregated back per document/folder.
export interface LinkPermission {
  documentId: string | null;
  folderId: string | null;
  nodeId: string;
  canView: boolean;
  canDownload: boolean;
}

/** DATAROOM_LINK only: document links have no permission surface. */
async function loadDataroomLink(
  actor: ApiActor,
  linkId: string,
): Promise<{ id: string; dataRoomId: string } | null> {
  if (!linkAllowed(actor, linkId)) return null;
  const link = await db.query.Link.findFirst({
    columns: { id: true, dataRoomId: true },
    where: {
      id: linkId,
      organizationId: actor.organizationId,
      linkType: "DATAROOM_LINK",
      RAW: (t) => activeLinkPredicate(t),
    },
  });
  if (!link?.dataRoomId) return null;
  if (!dataroomAllowed(actor, link.dataRoomId)) return null;
  // Key scopes above; the member's own room exclusion here.
  if (!(await roomVisibleToActor(link.dataRoomId, actor))) return null;
  return { id: link.id, dataRoomId: link.dataRoomId };
}

function aggregatePermissions(
  rows: Array<{
    nodeId: string;
    canView: boolean;
    canDownload: boolean;
    node: { id: string; nodeType: string; documentId: string | null } | null;
  }>,
): LinkPermission[] {
  const byTarget = new Map<string, LinkPermission>();

  for (const row of rows) {
    const node = row.node;
    if (!node) continue;

    if (node.nodeType === "FOLDER") {
      const key = `folder:${node.id}`;
      const existing = byTarget.get(key);
      if (!existing) {
        byTarget.set(key, {
          documentId: null,
          folderId: node.id,
          nodeId: node.id,
          canView: row.canView,
          canDownload: row.canDownload,
        });
      } else {
        existing.canView = existing.canView || row.canView;
        existing.canDownload = existing.canDownload || row.canDownload;
      }
      continue;
    }

    if (node.nodeType === "DOCUMENT" && node.documentId) {
      const key = `doc:${node.documentId}`;
      const existing = byTarget.get(key);
      if (!existing) {
        byTarget.set(key, {
          documentId: node.documentId,
          folderId: null,
          nodeId: node.id,
          canView: row.canView,
          canDownload: row.canDownload,
        });
      } else {
        existing.canView = existing.canView || row.canView;
        existing.canDownload = existing.canDownload || row.canDownload;
      }
    }
  }

  return [...byTarget.values()].sort((a, b) =>
    (a.documentId ?? a.folderId ?? "").localeCompare(
      b.documentId ?? b.folderId ?? "",
    ),
  );
}

export async function listLinkPermissions(
  actor: ApiActor,
  linkId: string,
): Promise<LinkPermission[] | null> {
  const link = await loadDataroomLink(actor, linkId);
  if (!link) return null;

  const rows = await db.query.nodePermission.findMany({
    columns: { nodeId: true, canView: true, canDownload: true },
    where: {
      RAW: (t) => andAll(eq(t.linkId, linkId), eq(t.ownerType, "LINK")),
    },
    with: {
      node: {
        columns: { id: true, nodeType: true, documentId: true },
      },
    },
  });

  return aggregatePermissions(rows);
}

export type UpdateLinkPermissionsInput = Array<{
  documentId?: string | undefined;
  folderId?: string | undefined;
  canView: boolean;
  canDownload: boolean;
}>;

export async function updateLinkPermissions(
  actor: ApiActor,
  linkId: string,
  permissions: UpdateLinkPermissionsInput,
  auditUser?: { id: string; name: string | null; email: string },
): Promise<{ updated: number } | null> {
  const link = await loadDataroomLink(actor, linkId);
  if (!link) return null;

  for (const perm of permissions) {
    if (!perm.documentId && !perm.folderId) {
      throw new ApiError({
        code: "bad_request",
        message: "Each permission must have either documentId or folderId",
      });
    }
    if (perm.documentId && perm.folderId) {
      throw new ApiError({
        code: "bad_request",
        message: "Permission cannot have both documentId and folderId",
      });
    }
  }

  const result = await applyLinkPermissionDiff(
    actor.organizationId,
    { linkId, permissions },
    auditUser ?? { id: actor.userId, name: null, email: "" },
  );
  if (!result.ok) {
    if (result.error === "not_found") return null;
    throw new ApiError({
      code: "bad_request",
      message: result.message ?? "Invalid permissions",
    });
  }
  return result.data;
}
