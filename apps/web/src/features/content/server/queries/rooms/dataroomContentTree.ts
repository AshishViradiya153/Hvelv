import { defined } from "@/lib/defined";

import "server-only";

import { db } from "@hvelv/db";

import { buildNodePaths } from "@/features/content/server/queries/folders/trees/folderTreeBuild";
import { ApiError } from "@/lib/api/errors";

/** Hard memory bound for export tree loads (all callers are exports). */
const MAX_EXPORT_NODES = 20_000;

export async function downloadTree(
  dataroomId: string,
  organizationId: string,
  preloadedRoom?: {
    id: string;
    name: string;
    organizationId: string;
    createdAt: Date;
    updatedAt: Date;
  } | null,
) {
  const room =
    preloadedRoom?.id === dataroomId &&
    preloadedRoom.organizationId === organizationId
      ? preloadedRoom
      : await db.query.dataRoom.findFirst({
          columns: {
            id: true,
            name: true,
            organizationId: true,
            createdAt: true,
            updatedAt: true,
          },
          where: { id: dataroomId, organizationId },
        });
  if (!room) return null;
  const nodes = await db.query.node.findMany({
    columns: {
      id: true,
      nodeType: true,
      parentId: true,
      name: true,
      position: true,
      createdAt: true,
      updatedAt: true,
    },
    where: {
      dataRoomId: dataroomId,
      spaceType: "DATAROOM",
      status: "active",
    },
    // Deterministic manual order (position is COLLATE "C"); export handlers may
    // re-sort explicitly (e.g. by name for archives).
    orderBy: { position: "asc", id: "asc" },
    limit: MAX_EXPORT_NODES + 1,
    with: {
      document: {
        columns: {
          id: true,
          name: true,
          updatedAt: true,
          downloadOnly: true,
        },
        with: {
          DocumentVersions: {
            columns: {
              id: true,
              versionNumber: true,
              type: true,
              contentType: true,
              pageCount: true,
              hasPages: true,
              fileSize: true,
              updatedAt: true,
              originalFilePath: true,
              transcodedFilePath: true,
              storageType: true,
            },
            where: { isPrimary: true },
            limit: 1,
          },
        },
      },
    },
  });
  if (nodes.length > MAX_EXPORT_NODES) {
    throw new ApiError({
      code: "payload_too_large",
      message:
        "This dataroom is too large to export in one file. Download it in smaller parts.",
    });
  }
  // Folder paths are derived from the parent chain, not a column.
  const paths = buildNodePaths(nodes);
  const folders = nodes
    .filter((n) => n.nodeType === "FOLDER" || n.nodeType === "SECTION")
    .map((n) => ({
      id: n.id,
      name: n.name,
      path: paths.get(n.id) ?? "",
      parentId: n.parentId,
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
    }));
  const documents = nodes
    .filter((n) => n.nodeType === "DOCUMENT")
    .map((n) => ({
      id: n.id,
      parentId: n.parentId,
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
      document: {
        id: defined(n.document).id,
        name: defined(n.document).name,
        updatedAt: defined(n.document).updatedAt,
        downloadOnly: defined(n.document).downloadOnly,
        DocumentVersions: defined(n.document).DocumentVersions,
      },
    }));
  return { ...room, folders, documents };
}
