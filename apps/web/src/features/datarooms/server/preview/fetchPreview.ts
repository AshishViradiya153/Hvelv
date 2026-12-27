import { defined } from "@/lib/defined";

import "server-only";

import { db } from "@hvelv/db";

import { featureAllowed } from "@/features/billing/server";
import {
  subtreeCountsOrEmpty,
  type SubtreeCounts,
} from "@/features/content/server";
import type { DataroomPreview } from "@/features/datarooms/server/types";
import { sortViewerItems } from "@/features/datarooms/shared/ordering/manualSort.ts";
import {
  resolveEffectivePerms,
  resolveNodePerm,
  resolveTreeVisibility,
} from "@/features/sharing/server";

/** Hard bound on preview payload work for mega-rooms (degraded flag). */
const PREVIEW_NODE_CAP = 10_000;

export async function fetchDataroomPreview({
  dataroomId,
  organizationId,
  groupId,
  linkId,
  audienceType,
  isPreview = false,
}: {
  dataroomId: string;
  organizationId: string;
  groupId?: string | undefined;
  linkId?: string | undefined;
  audienceType?: "GENERAL" | "GROUP" | "TEAM" | undefined;
  isPreview?: boolean | undefined;
}): Promise<DataroomPreview> {
  const [linkRow, room, fetchedNodes] = await Promise.all([
    linkId
      ? db.query.Link.findFirst({
          columns: { allowDownload: true, audienceType: true, groupId: true },
          where: { id: linkId, organizationId, dataRoomId: dataroomId },
        })
      : Promise.resolve(null),
    db.query.dataRoom.findFirst({
      columns: {
        id: true,
        name: true,
        description: true,
        enableQA: true,
        createdAt: true,
      },
      where: { id: dataroomId, organizationId },
    }),
    db.query.node.findMany({
      columns: {
        id: true,
        nodeType: true,
        parentId: true,
        name: true,
        position: true,
        indexNumber: true,
        createdAt: true,
        updatedAt: true,
      },
      where: {
        dataRoomId: dataroomId,
        organizationId,
        spaceType: "DATAROOM",
        status: "active",
      },
      orderBy: { position: "asc", id: "asc" },
      limit: PREVIEW_NODE_CAP + 1,
      with: {
        document: {
          columns: {
            id: true,
            name: true,
            downloadOnly: true,
          },
          where: { organizationId },
          with: {
            DocumentVersions: {
              columns: {
                id: true,
                versionNumber: true,
                type: true,
                contentType: true,
                fileSize: true,
                hasPages: true,
                pageCount: true,
                updatedAt: true,
              },
              where: { isPrimary: true },
              limit: 1,
            },
          },
        },
      },
    }),
  ]);
  if (!room) {
    throw new Error("Dataroom not found");
  }
  const truncated = fetchedNodes.length > PREVIEW_NODE_CAP;
  const nodes = truncated
    ? fetchedNodes.slice(0, PREVIEW_NODE_CAP)
    : fetchedNodes;
  const folders = nodes.filter((n) => n.nodeType === "FOLDER").map((n) => n);
  const sectionNodes = nodes.filter((n) => n.nodeType === "SECTION");
  const documentNodes = nodes.filter((n) => n.nodeType === "DOCUMENT");
  const folderRows = folders.map((n) => ({
    id: n.id,
    name: n.name,
    parentId: n.parentId,
    position: n.position,
    indexNumber: n.indexNumber,
    createdAt: n.createdAt,
    updatedAt: n.updatedAt,
  }));
  const sectionRows = sectionNodes.map((n) => ({
    id: n.id,
    name: n.name,
    parentId: n.parentId,
    position: n.position,
    indexNumber: n.indexNumber,
    createdAt: n.createdAt,
    updatedAt: n.updatedAt,
  }));
  const documents = documentNodes.map((n) => ({
    id: n.id,
    parentId: n.parentId,
    position: n.position,
    indexNumber: n.indexNumber,
    createdAt: n.createdAt,
    document: {
      id: defined(n.document).id,
      name: defined(n.document).name,
      downloadOnly: defined(n.document).downloadOnly,
      versions: defined(n.document).DocumentVersions,
    },
  }));
  const linkAllowDownload = linkRow?.allowDownload === true;
  const resolvedAudienceType =
    audienceType ?? linkRow?.audienceType ?? "GENERAL";
  const allNodeIds = nodes.map((node) => node.id);
  const permsById = linkId
    ? await resolveEffectivePerms(db, {
        dataRoomId: dataroomId,
        nodeIds: allNodeIds,
        linkId,
        audienceType: resolvedAudienceType,
        linkGroupId: linkRow?.groupId ?? null,
        viewGroupId: groupId ?? null,
        linkAllowDownload,
        downloadOnlyByNodeId: new Map(
          documentNodes
            .filter((node) => node.document?.downloadOnly === true)
            .map((node) => [node.id, true]),
        ),
        isPreview,
      })
    : new Map<string, { canView: boolean; canDownload: boolean }>();
  const permFor = (nodeId: string, downloadOnly: boolean) =>
    permsById.get(nodeId) ??
    resolveNodePerm({
      linkRow: null,
      groupRow: null,
      audienceType: resolvedAudienceType,
      linkAllowDownload,
      downloadOnly,
      isPreview,
    });
  const foldersWithPermissions = folderRows.map((folderRow) => ({
    ...folderRow,
    permissions: permFor(folderRow.id, false),
  }));
  const documentsWithPermissions = documents.map((doc) => ({
    ...doc,
    permissions: permFor(doc.id, doc.document.downloadOnly),
  }));
  const sectionsWithPermissions = sectionRows.map((sectionRow) => ({
    ...sectionRow,
    permissions: permFor(sectionRow.id, false),
  }));
  // Hide denied items and their subtree.
  const canViewById = new Map<string, boolean>([
    ...foldersWithPermissions.map(
      (f) => [f.id, f.permissions.canView] as const,
    ),
    ...sectionsWithPermissions.map(
      (s) => [s.id, s.permissions.canView] as const,
    ),
    ...documentsWithPermissions.map(
      (documentsWithPermission) =>
        [
          documentsWithPermission.id,
          documentsWithPermission.permissions.canView,
        ] as const,
    ),
  ]);
  const { hiddenIds, effectiveParentId } = resolveTreeVisibility(
    nodes.map((node) => ({ id: node.id, parentId: node.parentId ?? null })),
    canViewById,
  );
  // Counted over what this viewer can see: totals over the whole room would
  // reveal how much a folder withholds from them.
  const subtreeByFolder = visibleSubtreeCounts(
    nodes.filter((node) => !hiddenIds.has(node.id)),
  );
  const validVisibleFolders = foldersWithPermissions
    .filter((f) => !hiddenIds.has(f.id))
    .map((f) => ({
      ...f,
      subtreeCounts: subtreeCountsOrEmpty(subtreeByFolder.get(f.id)),
    }));
  const validVisibleDocuments = documentsWithPermissions.filter(
    (documentsWithPermission) => !hiddenIds.has(documentsWithPermission.id),
  );
  const validVisibleSections = sectionsWithPermissions.filter(
    (s) => !hiddenIds.has(s.id),
  );
  const rootFolders: typeof validVisibleFolders = [];
  const folderChildren = new Map<string, typeof validVisibleFolders>();
  validVisibleFolders.forEach((folderRow) => {
    const parentId = effectiveParentId(folderRow.parentId);
    if (!parentId) {
      rootFolders.push(folderRow);
    } else {
      const siblings = folderChildren.get(parentId);
      if (siblings) {
        siblings.push(folderRow);
      } else {
        folderChildren.set(parentId, [folderRow]);
      }
    }
  });
  const sortedRootFolders = sortViewerItems(rootFolders);
  const sortedFolderChildren = new Map(
    [...folderChildren.entries()].map(([parentId, children]) => [
      parentId,
      sortViewerItems(children),
    ]),
  );
  const documentsByFolder = new Map<string, typeof validVisibleDocuments>();
  validVisibleDocuments.forEach((doc) => {
    const folderKey = effectiveParentId(doc.parentId) || "root";
    const docs = documentsByFolder.get(folderKey);
    if (docs) {
      docs.push(doc);
    } else {
      documentsByFolder.set(folderKey, [doc]);
    }
  });
  const sortedDocumentsByFolder = Object.fromEntries(
    [...documentsByFolder.entries()].map(([folderKey, docs]) => [
      folderKey,
      sortViewerItems(docs),
    ]),
  );
  return {
    dataroom: {
      id: room.id,
      name: room.name,
      description: room.description,
      enableQA: Boolean(
        room.enableQA && (await featureAllowed(organizationId, "qa")),
      ),
      createdAt: room.createdAt,
    },
    folders: sortViewerItems(validVisibleFolders),
    sections: sortViewerItems(validVisibleSections),
    folderTree: {
      root: sortedRootFolders,
      children: Object.fromEntries(sortedFolderChildren),
    },
    documentsByFolder: sortedDocumentsByFolder,
    permissions: {
      hasGroupRestrictions: !!groupId,
      hasLinkRestrictions: !!linkId,
      totalFolders: validVisibleFolders.length,
      totalDocuments: validVisibleDocuments.length,
      // Bulk button follows the link toggle only; rows drive single-file.
      allowDownload: isPreview ? false : linkAllowDownload,
    },
    ...(truncated ? { truncated: true } : {}),
  };
}

/** Recursive DOCUMENT/FOLDER totals under each folder (root excluded), like
 *  `countRoomSubtreeByFolders`, but over an already-filtered node set. */
function visibleSubtreeCounts(
  nodes: ReadonlyArray<{
    id: string;
    parentId: string | null;
    nodeType: string;
  }>,
): Map<string, SubtreeCounts> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const counts = new Map<string, SubtreeCounts>();
  for (const node of nodes) {
    if (node.nodeType !== "DOCUMENT" && node.nodeType !== "FOLDER") continue;
    const seen = new Set<string>([node.id]);
    let parentId = node.parentId;
    while (parentId && !seen.has(parentId)) {
      seen.add(parentId);
      const parent = byId.get(parentId);
      if (!parent) break;
      if (parent.nodeType === "FOLDER") {
        const c = counts.get(parent.id) ?? { documents: 0, folders: 0 };
        if (node.nodeType === "DOCUMENT") c.documents += 1;
        else c.folders += 1;
        counts.set(parent.id, c);
      }
      parentId = parent.parentId;
    }
  }
  return counts;
}
