import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { existsLibraryPlacement } from "@/features/content/server/nodes/service/helpers/libraryPlacement";
import { memberZipEmail } from "@/features/viewer/server/downloads/bulk/queuedZip";
import {
  assertZipItemCount,
  ZIP_MAX_ITEMS,
} from "@/features/viewer/server/downloads/request/limits";
import { type DownloadManifest } from "@/features/viewer/server/downloads/zip/manifest";

import "server-only";

import { NextRequest } from "next/server";
import { waitUntil } from "@vercel/functions";

import { db, eq, inArray, isNull } from "@hvelv/db";

import { filterAccessibleDocuments } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import {
  addPlacementsToZip,
  queueZipDownload,
} from "@/lib/api/handlers/downloads/zipDownload";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { andAll } from "@/lib/db/sqlPredicates";
import {
  createZipFolderBuilder,
  relativeArchivePath,
} from "@/lib/storage/bulkZip";
import { metadataToSource } from "@/lib/utils/misc/jsonMetadata";
import { emitFolderDownload } from "@/lib/webhooks/emitOperations";

interface FolderDownloadRouteParams extends RouteParams {
  folderId: string;
}
export interface FolderDownloadArgs {
  organizationId: string;
  userId: string;
  userEmail: string;
  role: "owner" | "admin" | "member";
  organizationMetadata: string | null;
  envelopeData: boolean;
}

async function downloadFolderCore(
  request: NextRequest,
  context: FolderDownloadArgs,
  params: FolderDownloadRouteParams,
) {
  const { folderId } = params;
  const isPersonal = request.nextUrl.searchParams.get("space") === "personal";
  const rootFolder = await db.query.node.findFirst({
    columns: {
      id: true,
      name: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, folderId),
          eq(t.organizationId, context.organizationId),
          eq(t.spaceType, isPersonal ? "PERSONAL" : "LIBRARY"),
          ...(isPersonal ? [eq(t.ownerId, context.userId)] : []),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
        ),
    },
  });
  if (!rootFolder) {
    throw new ApiError({
      code: "not_found",
      message: "Folder not found",
    });
  }
  const { scopedDescendantIds } =
    await import("@/features/content/server/nodes/service/helpers/queries");
  const descendantFolderIds = await scopedDescendantIds(
    db,
    isPersonal
      ? {
          space: "PERSONAL",
          organizationId: context.organizationId,
          ownerId: context.userId,
        }
      : { space: "LIBRARY", organizationId: context.organizationId },
    [rootFolder.id],
    20_001,
  );
  // The file cap applies to documents (asserted on docNodes below), not to
  // folder structure: 900 folders + 200 documents is a 200-file ZIP. This
  // bound is only a memory safety limit on the tree walk.
  if (descendantFolderIds.length > 20_000) {
    throw new ApiError({
      code: "payload_too_large",
      message:
        "This folder is too large to download in one part. Download it in smaller parts.",
    });
  }
  const subfolders = await db.query.node.findMany({
    columns: {
      id: true,
      name: true,
      parentId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, descendantFolderIds),
          eq(t.organizationId, context.organizationId),
          eq(t.spaceType, isPersonal ? "PERSONAL" : "LIBRARY"),
          ...(isPersonal ? [eq(t.ownerId, context.userId)] : []),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
        ),
    },
  });
  const allFolders = subfolders;
  const folderIds = allFolders.map((f) => f.id);
  // Archive paths derived from the parent chain — hierarchy is parentId, never a stored path.
  const byId = new Map(allFolders.map((f) => [f.id, f]));
  const archivePathOf = (id: string): string => {
    const parts: string[] = [];
    const seen = new Set<string>();
    let current: string | null | undefined = id;
    while (current && !seen.has(current)) {
      seen.add(current);
      const row = byId.get(current);
      if (!row) break;
      parts.unshift(row.name);
      current = row.parentId;
    }
    return `/${parts.join("/")}`;
  };
  const rootArchivePath = archivePathOf(rootFolder.id);
  const docNodes = await db.query.node.findMany({
    columns: { id: true, documentId: true, parentId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, context.organizationId),
          eq(t.spaceType, isPersonal ? "PERSONAL" : "LIBRARY"),
          ...(isPersonal ? [eq(t.ownerId, context.userId)] : []),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
          inArray(t.parentId, folderIds),
        ),
    },
    limit: ZIP_MAX_ITEMS + 1,
  });
  assertZipItemCount(docNodes.length);
  const rawDocIds = [
    ...new Set(
      docNodes
        .map((n) => n.documentId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  // Library ZIPs obey the same document gate as direct downloads
  const accessibleDocIds = isPersonal
    ? new Set(rawDocIds)
    : await filterAccessibleDocuments(context, rawDocIds);
  const docIds = rawDocIds.filter((id) => accessibleDocIds.has(id));
  const allDocuments = await db.query.document.findMany({
    columns: {
      id: true,
      name: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, context.organizationId),
          inArray(t.id, docIds),
          eq(t.status, "active"),
          isNull(t.deletedAt),
          ...(isPersonal
            ? []
            : [existsLibraryPlacement(t.id, "active", context.organizationId)]),
        ),
    },
    with: {
      DocumentVersions: {
        columns: {
          id: true,
          type: true,
          originalFilePath: true,
          transcodedFilePath: true,
          contentType: true,
          storageType: true,
          pageCount: true,
        },
        where: { isPrimary: true },
        limit: 1,
      },
    },
  });
  const downloadableById = new Map(
    allDocuments
      .filter(
        (doc) =>
          doc.DocumentVersions[0] &&
          doc.DocumentVersions[0].type !== "notion" &&
          doc.DocumentVersions[0].storageType === "S3_PATH",
      )
      .map((doc) => [doc.id, doc]),
  );
  if (downloadableById.size === 0) {
    throw new ApiError({
      code: "not_found",
      message: "No downloadable documents in folder",
    });
  }
  const builder = createZipFolderBuilder({
    rootFolder: { path: rootArchivePath, name: rootFolder.name },
  });
  // Manifest relativePath MUST equal the ZIP entry path, or Recreate rebuilds a wrong layout.
  const manifest: DownloadManifest = { items: [] };
  const zipRoot = { path: rootArchivePath, name: rootFolder.name };
  const zipDirOf = (absolutePath: string): string =>
    relativeArchivePath(zipRoot, absolutePath);
  // Placements preserved: a doc in two folders appears under both.
  addPlacementsToZip({
    builder,
    manifest,
    folders: allFolders.map((folder) => ({
      ...folder,
      path: archivePathOf(folder.id),
    })),
    placements: docNodes.flatMap((placement) => {
      if (!placement.documentId || !placement.parentId) return [];
      const doc = downloadableById.get(placement.documentId);
      if (!doc) return [];
      return [
        {
          nodeId: placement.id,
          parentId: placement.parentId,
          documentId: placement.documentId,
          fileName: doc.name,
          version: doc.DocumentVersions[0],
        },
      ];
    }),
    manifestDirOf: (folder) => zipDirOf(folder.path),
  });

  const orgMetadataSource = metadataToSource(context.organizationMetadata);
  const deliveryEmail = memberZipEmail(context.userEmail);

  return queueZipDownload({
    request,
    builder,
    manifest,
    zipName: rootFolder.name,
    zipFallback: `folder-${rootFolder.id.slice(0, 8)}`,
    emailTo: deliveryEmail,
    audience: "teamMember",
    requestArgs: {
      organizationId: context.organizationId,
      requesterType: "USER",
      requestedBy: context.userId,
      requesterName: context.userEmail,
      scopeType: isPersonal ? "PERSONAL_FOLDER" : "LIBRARY_FOLDER",
      scopeId: rootFolder.id,
      dataroomId: null,
      exportTitle: rootFolder.name,
      watermark: { enabled: false },
      documentIds: [...downloadableById.keys()],
      orgMetadataSource,
    },
    envelopeData: context.envelopeData,
    onQueued: (reused) => {
      if (isPersonal || reused) return;
      waitUntil(
        emitFolderDownload({
          tx: db,
          organizationId: context.organizationId,
          folder: { id: rootFolder.id, name: rootFolder.name },
          viewer: {
            id: context.userId,
            email: context.userEmail || null,
            name: context.userEmail || null,
          },
          documentIds: [...downloadableById.keys()],
        }).catch((error: unknown) => {
          console.error("Failed to emit folder download:", error);
        }),
      );
    },
  });
}

export async function downloadFolderV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  // Link/dataroom-narrowed keys must never ZIP library/personal folders.
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return downloadFolderCore(
    request,
    {
      organizationId: context.organizationId,
      userId: actor.userId,
      userEmail: context.userEmail,
      role: actor.role,
      organizationMetadata: context.organization.metadata,
      envelopeData: true,
    },
    { ...params, folderId: routeParam(params, "id") },
  );
}
