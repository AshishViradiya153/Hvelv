import "server-only";

import { db, eq, inArray } from "@hvelv/db";

import { isAdmin } from "@/features/auth";
import {
  assertNotLinkScoped,
  dataroomAllowed,
  type ApiActor,
} from "@/features/auth/server";
import {
  dataroomWritableError,
  lockWritableRoomTx,
  roomDocumentWhere,
} from "@/features/datarooms/server";
import { diffNodePermissions } from "@/features/sharing/server/permissions/applyDiff.ts";
import {
  lockGrantee,
  writeNodePermissions,
} from "@/features/sharing/server/permissions/nodePermWrite";
import { normalizePerms } from "@/features/sharing/shared/permissions/permToggles.ts";
import { ApiError } from "@/lib/api/errors";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { resolveAuditUser } from "@/lib/audit/auditActor";
import { auditGroupPerms } from "@/lib/audit/dataroomAdminAudit";
import { andAll } from "@/lib/db/sqlPredicates";

/** Membership grants need links:permissions (not just contacts:groups) on every transport. */
export function assertGroupMembershipManager(actor: ApiActor): void {
  if (!isAdmin(actor.role)) {
    throw new ApiError({
      code: "forbidden",
      message:
        "Managing group membership requires the per-file sharing permission",
    });
  }
}

/** Archived rooms are frozen: service-layer writes must not bypass the
 *  writable check the server actions enforce (REST/v1 inherit it here). */
export async function assertRoomWritable(
  actor: ApiActor,
  dataRoomId: string | null,
): Promise<void> {
  if (!dataRoomId) return;
  const writableError = await dataroomWritableError(
    dataRoomId,
    actor.organizationId,
    { userId: actor.userId, scope: actor.scope },
  );
  if (writableError) {
    throw new ApiError({ code: "forbidden", message: writableError });
  }
}

export interface GroupNodePermissionInput {
  documentId?: string | undefined;
  folderId?: string | undefined;
  canView: boolean;
  canDownload: boolean;
}

/** Shared group node-permission writer (actions + v1 REST): enforces
 * links:permissions, live/visible/writable room, in-room targets. */
export async function updateGroupNodePermissions(
  actor: ApiActor,
  groupId: string,
  permissionsInput: GroupNodePermissionInput[],
): Promise<{ updated: number }> {
  assertNotLinkScoped(
    actor,
    "Link-scoped keys cannot modify group permissions",
  );
  assertGroupMembershipManager(actor);
  const organizationId = actor.organizationId;

  const group = await db.query.ViewerGroup.findFirst({
    columns: { id: true, name: true, dataRoomId: true, archivedAt: true },
    where: { id: groupId, organizationId },
  });
  if (
    !group ||
    group.archivedAt ||
    !group.dataRoomId ||
    !dataroomAllowed(actor, group.dataRoomId) ||
    !(await roomVisibleToActor(group.dataRoomId, actor))
  ) {
    throw new ApiError({
      code: "not_found",
      message: "Group not found or access denied",
    });
  }
  await assertRoomWritable(actor, group.dataRoomId);

  const permissions = permissionsInput.map((perm) => {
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
    return { ...perm, ...normalizePerms(perm.canView, perm.canDownload) };
  });

  // Dedupe targets: identical repeats merge, conflicting flags are a 400.
  const unique: typeof permissions = [];
  const seen = new Map<string, (typeof permissions)[number]>();
  for (const perm of permissions) {
    const key = perm.documentId
      ? `doc:${perm.documentId}`
      : `folder:${perm.folderId}`;
    const prev = seen.get(key);
    if (prev) {
      if (
        prev.canView !== perm.canView ||
        prev.canDownload !== perm.canDownload
      ) {
        throw new ApiError({
          code: "bad_request",
          message: `Conflicting permissions for the same target: ${key}`,
        });
      }
      continue;
    }
    seen.set(key, perm);
    unique.push(perm);
  }

  const roomId = group.dataRoomId;
  const result = await db.transaction(async (tx) => {
    await lockWritableRoomTx(tx, roomId, organizationId);
    await lockGrantee(tx, { ownerType: "GROUP", groupId });
    const documentIds = [
      ...new Set(
        unique.map((p) => p.documentId).filter((id): id is string => !!id),
      ),
    ];
    const validDocuments =
      documentIds.length > 0
        ? await tx.query.document.findMany({
            columns: { id: true },
            where: {
              RAW: (t) =>
                roomDocumentWhere(documentIds, organizationId, roomId, t),
            },
          })
        : [];
    const validDocumentIds = new Set(validDocuments.map((d) => d.id));
    const folderIds = [
      ...new Set(
        unique.map((p) => p.folderId).filter((id): id is string => !!id),
      ),
    ];
    const validFolders =
      folderIds.length > 0
        ? await tx.query.node.findMany({
            columns: { id: true },
            where: {
              RAW: (t) =>
                andAll(
                  inArray(t.id, folderIds),
                  eq(t.dataRoomId, roomId),
                  eq(t.spaceType, "DATAROOM"),
                  eq(t.nodeType, "FOLDER"),
                  eq(t.status, "active"),
                ),
            },
          })
        : [];
    const validFolderIds = new Set(validFolders.map((f) => f.id));
    const validTargets = unique.filter((perm) =>
      perm.documentId
        ? validDocumentIds.has(perm.documentId)
        : perm.folderId
          ? validFolderIds.has(perm.folderId)
          : false,
    );
    if (validTargets.length !== unique.length) {
      const invalid = unique
        .filter((perm) =>
          perm.documentId
            ? !validDocumentIds.has(perm.documentId)
            : !validFolderIds.has(perm.folderId ?? ""),
        )
        .slice(0, 5)
        .map((perm) => perm.documentId ?? perm.folderId);
      throw new ApiError({
        code: "bad_request",
        message: `Unknown or unavailable permission targets: ${invalid.join(", ")}`,
      });
    }
    const { ops, nChg, nDoc, nFolder } = await diffNodePermissions(
      tx,
      { ownerType: "GROUP", groupId },
      roomId,
      validTargets,
    );
    await writeNodePermissions(tx, { ownerType: "GROUP", groupId }, ops);
    return { updated: nChg, nChg, nDoc, nFolder };
  });

  if (result.nChg > 0) {
    auditGroupPerms(
      organizationId,
      await resolveAuditUser(actor.userId),
      { id: group.id, name: group.name, dataRoomId: roomId },
      {
        changeCount: result.nChg,
        documentCount: result.nDoc,
        folderCount: result.nFolder,
      },
    );
  }
  return { updated: result.updated };
}
