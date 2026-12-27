import "server-only";

import { asc, db, eq, inArray } from "@hvelv/db";

import { resolveNearestAncestorPerms } from "@/features/sharing/server/permissions/ancestorPerms";
import { aggregateFlags } from "@/features/sharing/server/permissions/effectivePerm";
import {
  composeEffectivePerms,
  resolveEffectivePerms,
} from "@/features/sharing/server/permissions/effectivePerms";
import { aggregateTargetFlags } from "@/features/sharing/server/permissions/nodePermWrite";
import { andAll } from "@/lib/db/sqlPredicates";
import { roomInOrg } from "@/lib/db/tenancy";

export type PermissionGridGrantee =
  | {
      ownerType: "GROUP";
      groupId: string;
    }
  | {
      ownerType: "LINK";
      linkId: string;
    };
export type PermissionGrid = {
  folders: {
    id: string;
    name: string;
    parentId: string | null;
    canView: boolean;
    canDownload: boolean;
    hasPermission: boolean;
  }[];
  documents: {
    id: string;
    name: string;
    parentId: string | null;
    canView: boolean;
    canDownload: boolean;
    hasPermission: boolean;
    /** Room folders containing this document; the tree shows it once. */
    locationCount: number;
  }[];
};
function dedupeDocuments(args: {
  rows: Array<{
    id: string;
    parentId: string | null;
    document: { id: string; name: string } | null;
  }>;
  folders: Array<{ id: string; parentId: string | null }>;
  effectiveById: Map<string, { canView: boolean; canDownload: boolean }>;
  permissionMap: Map<string, { canView: boolean; canDownload: boolean }>;
  /** Download flag for placements with no row in the effective map
   *  (the link's allowDownload default for LINK grantees). */
  downloadDefault?: boolean | undefined;
}): PermissionGrid["documents"] {
  const parentOf = new Map(
    args.folders.map((folder) => [folder.id, folder.parentId] as const),
  );
  const depthOf = (folderId: string | null): number => {
    let depth = 0;
    let current = folderId;
    const seen = new Set<string>();
    while (current && parentOf.has(current) && !seen.has(current)) {
      seen.add(current);
      current = parentOf.get(current) ?? null;
      depth += 1;
    }
    return depth;
  };
  const byDocument = new Map<string, Array<(typeof args.rows)[number]>>();
  for (const row of args.rows) {
    if (!row.document) continue;
    const list = byDocument.get(row.document.id) ?? [];
    list.push(row);
    byDocument.set(row.document.id, list);
  }
  return [...byDocument.entries()]
    .map(([documentId, placements]) => {
      // Surface a cross-listed document at its shallowest folder; the count
      // tells the admin the other placements exist.
      const primary = placements.toSorted((a, b) => {
        const depth = depthOf(a.parentId) - depthOf(b.parentId);
        if (depth !== 0) return depth;
        const parent = (a.parentId ?? "").localeCompare(b.parentId ?? "");
        return parent !== 0 ? parent : a.id.localeCompare(b.id);
      })[0];
      if (!primary) return null;
      // Row-less placements default to viewable; download follows the
      // caller's default (link allowDownload) instead of hard-false.
      const flags = aggregateFlags(
        placements.map(
          (placement) => args.effectiveById.get(placement.id) ?? null,
        ),
        { defaultView: true, defaultDownload: args.downloadDefault ?? false },
      );
      return {
        id: documentId,
        name: primary.document?.name ?? "",
        parentId: primary.parentId ?? null,
        canView: flags.canView,
        canDownload: flags.canDownload,
        hasPermission: args.permissionMap.has(`doc:${documentId}`),
        locationCount: placements.length,
      };
    })
    .filter((doc): doc is NonNullable<typeof doc> => doc !== null)
    .toSorted(
      (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
    );
}
export async function getDataroomPermissionGrid(
  dataRoomId: string,
  organizationId: string,
  grantee: PermissionGridGrantee,
): Promise<PermissionGrid> {
  const [folders, documents, link] = await Promise.all([
    db.query.node.findMany({
      columns: {
        id: true,
        name: true,
        parentId: true,
      },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.dataRoomId, dataRoomId),
            roomInOrg(dataRoomId, organizationId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
      orderBy: (t) => [asc(t.name), asc(t.id)],
    }),
    db.query.node.findMany({
      columns: {
        id: true,
        documentId: true,
        parentId: true,
      },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.dataRoomId, dataRoomId),
            roomInOrg(dataRoomId, organizationId),
            eq(t.spaceType, "DATAROOM"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
          ),
      },
      with: {
        document: {
          columns: {
            id: true,
            name: true,
            downloadOnly: true,
          },
        },
      },
    }),
    grantee.ownerType === "LINK"
      ? db.query.Link.findFirst({
          columns: {
            audienceType: true,
            groupId: true,
            allowDownload: true,
          },
          where: { id: grantee.linkId, dataRoomId, organizationId },
        })
      : Promise.resolve(null),
  ]);
  // Second phase: permissions only for this room's nodes (was: every
  // grantee row in every room, filtered in JS below).
  const roomNodeIdsForPerms = [
    ...folders.map((folder) => folder.id),
    ...documents.map((node) => node.id),
  ];
  const permissions =
    roomNodeIdsForPerms.length > 0
      ? await db.query.nodePermission.findMany({
          columns: {
            nodeId: true,
            canView: true,
            canDownload: true,
          },
          where: {
            RAW: (t) =>
              andAll(
                inArray(t.nodeId, roomNodeIdsForPerms),
                grantee.ownerType === "GROUP"
                  ? andAll(
                      eq(t.groupId, grantee.groupId),
                      eq(t.ownerType, "GROUP"),
                    )
                  : andAll(
                      eq(t.linkId, grantee.linkId),
                      eq(t.ownerType, "LINK"),
                    ),
              ),
          },
          with: {
            node: {
              columns: { id: true, nodeType: true, documentId: true },
            },
          },
        })
      : [];
  const sortedDocuments = documents.toSorted((a, b) => {
    const nameCompare = (a.document?.name ?? "").localeCompare(
      b.document?.name ?? "",
    );
    if (nameCompare !== 0) return nameCompare;
    return a.id.localeCompare(b.id);
  });
  const folderFlags = new Map<
    string,
    {
      canView: boolean;
      canDownload: boolean;
    }
  >();
  const docFlagRows = new Map<
    string,
    Array<{
      canView: boolean;
      canDownload: boolean;
    }>
  >();
  const roomNodeIds = new Set([
    ...folders.map((folder) => folder.id),
    ...documents.map((node) => node.id),
  ]);
  for (const perm of permissions) {
    if (!roomNodeIds.has(perm.nodeId)) continue;
    const nodeType = perm.node.nodeType;
    if (nodeType === "FOLDER") {
      folderFlags.set(perm.nodeId, {
        canView: perm.canView,
        canDownload: perm.canDownload,
      });
    } else if (nodeType === "DOCUMENT" && perm.node.documentId) {
      const list = docFlagRows.get(perm.node.documentId) ?? [];
      list.push({ canView: perm.canView, canDownload: perm.canDownload });
      docFlagRows.set(perm.node.documentId, list);
    }
  }
  const permissionMap = new Map<
    string,
    {
      canView: boolean;
      canDownload: boolean;
    }
  >();
  for (const [folderId, flags] of folderFlags) {
    permissionMap.set(`folder:${folderId}`, flags);
  }
  for (const [documentId, rows] of docFlagRows) {
    const agg = aggregateTargetFlags(rows);
    if (agg.hasRow) {
      permissionMap.set(`doc:${documentId}`, {
        canView: agg.canView,
        canDownload: agg.canDownload,
      });
    }
  }
  const nodeIds = [
    ...folders.map((folder) => folder.id),
    ...documents.map((node) => node.id),
  ];
  const downloadOnlyByNodeId = new Map(
    documents
      .filter((node) => node.document?.downloadOnly === true)
      .map((node) => [node.id, true]),
  );
  const effectiveById =
    grantee.ownerType === "LINK"
      ? await resolveEffectivePerms(db, {
          dataRoomId,
          nodeIds,
          linkId: grantee.linkId,
          audienceType: link?.audienceType ?? "GENERAL",
          linkGroupId: link?.groupId ?? null,
          linkAllowDownload: link?.allowDownload === true,
          downloadOnlyByNodeId,
        })
      : // GROUP grantees resolve through the same enforcement composition
        // as GROUP link viewers — raw ancestor rows alone would miss the
        // download-only override (and stored-flag defaults).
        composeEffectivePerms({
          nodeIds,
          linkByNode: new Map(),
          groupByNode: await resolveNearestAncestorPerms(db, {
            dataRoomId,
            nodeIds,
            grantee: { ownerType: "GROUP", groupId: grantee.groupId },
          }),
          audienceType: "GROUP",
          linkAllowDownload: false,
          downloadOnlyByNodeId,
        });

  const downloadDefault =
    grantee.ownerType === "LINK" ? link?.allowDownload === true : false;

  return {
    folders: folders.map((folder) => {
      const permission = permissionMap.get(`folder:${folder.id}`);
      return {
        ...folder,
        canView: effectiveById.get(folder.id)?.canView ?? true,
        canDownload:
          effectiveById.get(folder.id)?.canDownload ?? downloadDefault,
        hasPermission: !!permission,
      };
    }),
    documents: dedupeDocuments({
      rows: sortedDocuments,
      folders,
      effectiveById,
      permissionMap,
      downloadDefault,
    }),
  };
}
