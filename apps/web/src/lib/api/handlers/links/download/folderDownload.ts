import "server-only";

import { NextRequest } from "next/server";
import { waitUntil } from "@vercel/functions";

import { db, sql } from "@hvelv/db";

import { rebaseVisibleFolderPaths } from "@/features/content/shared/exports/indexFileRows";
import { roomIsArchived } from "@/features/datarooms/server/rooms/archiveGate";
import { assertLinkDownloadAccess } from "@/features/viewer/server/downloads/request/linkDownloadAccess";
import { type DownloadManifest } from "@/features/viewer/server/downloads/zip/manifest";
import { parseDataroomFolderDownload } from "@/features/viewer/server/view/schemas/linkDownloadSchema";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import {
  addPlacementsToZip,
  queueZipDownload,
} from "@/lib/api/handlers/downloads/zipDownload";
import {
  folderViewQuery,
  isPlainDownloadableVersion,
  loadRoomFolderDownloadTree,
  prepareLinkDeliveryEmail,
  prepareLinkZipMeta,
  resolveLinkDownloadVisibility,
} from "@/lib/api/handlers/links/download/roomDownloadContext";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";
import {
  createZipFolderBuilder,
  relativeArchivePath,
} from "@/lib/storage/bulkZip";
import { emitFolderDownload } from "@/lib/webhooks/emitOperations";

/** ZIP one folder; `folder.downloaded` fires on queue. */
async function handleFolderDownload(request: NextRequest) {
  try {
    await enforcePublicRateLimit({
      request,
      bucket: "links-download-folder",
      limit: 10,
      windowSeconds: 60,
    });
    const parsed = parseDataroomFolderDownload(await readJsonBody(request));
    if (!parsed.ok) {
      throw new ApiError({ code: "bad_request", message: parsed.error });
    }
    const {
      linkId,
      viewId,
      folderId,
      dataRoomId,
      notifyEmail,
      assetToken: bodyAssetToken,
      emailOptIn,
    } = parsed.data;
    if (!linkId || !viewId || !folderId || !dataRoomId) {
      throw new ApiError({
        code: "bad_request",
        message: "linkId, viewId, folderId, and dataRoomId are required",
      });
    }
    const viewRow = await db.query.View.findFirst(
      folderViewQuery(viewId, linkId),
    );

    const view = viewRow
      ? {
          ...viewRow,
          link: viewRow.Link
            ? {
                ...viewRow.Link,
                domain: viewRow.Link.Domain,
                dataRoom: viewRow.Link.dataRoom,
              }
            : null,
        }
      : null;

    if (!view) {
      throw new ApiError({
        code: "not_found",
        message: "View not found",
      });
    }

    if (!view.link) {
      throw new ApiError({
        code: "not_found",
        message: "Link not found",
      });
    }

    if (view.link.linkType !== "DATAROOM_LINK") {
      throw new ApiError({
        code: "forbidden",
        message: "Invalid link type",
      });
    }

    if (!view.dataRoomId || !view.link.dataRoomId) {
      throw new ApiError({
        code: "bad_request",
        message: "Dataroom context missing",
      });
    }

    if (dataRoomId !== view.dataRoomId || dataRoomId !== view.link.dataRoomId) {
      throw new ApiError({
        code: "forbidden",
        message: "Dataroom does not match this view",
      });
    }

    const organizationId = view.link.organizationId;
    if (!organizationId) {
      throw new ApiError({
        code: "unauthorized",
        message: "Unauthorized",
      });
    }

    await assertLinkDownloadAccess({
      request,
      linkId,
      viewId,
      assetToken: bodyAssetToken,
      view,
      link: view.link,
      organizationId,
      roomArchived: roomIsArchived(view.link.dataRoom),
    });

    const { rootFolder, rootPath, allFolders, allDocuments } =
      await loadRoomFolderDownloadTree({
        dataRoomId,
        organizationId,
        rootFolderId: folderId,
      });

    const ancestorResult = await db.execute<{
      id: string;
      parent_id: string | null;
    }>(sql`WITH RECURSIVE anc(id, parent_id, depth) AS (
      SELECT id, "parentId", 0 FROM node
      WHERE id = ${rootFolder.parentId} AND "organizationId" = ${organizationId}
      UNION ALL
      SELECT n.id, n."parentId", a.depth + 1
      FROM node n JOIN anc a ON n.id = a.parent_id
      WHERE a.depth < 64 AND n."organizationId" = ${organizationId}
    ) SELECT id, parent_id FROM anc;`);

    const ancestorRowsArr =
      (
        ancestorResult as {
          rows?: Array<{ id: string; parent_id: string | null }> | undefined;
        }
      ).rows ?? [];
    const ancestorRows = ancestorRowsArr.map((n) => ({
      id: n.id,
      parentId: n.parent_id ?? null,
    }));
    const { documentPermissionMap, folderPermissionMap, hiddenIds } =
      await resolveLinkDownloadVisibility({
        linkId: view.link.id,
        dataRoomId,
        audienceType: view.link.audienceType,
        viewGroupId: view.groupId,
        linkGroupId: view.link.groupId,
        linkAllowDownload: view.link.allowDownload === true,
        folders: allFolders,
        documents: allDocuments.map((d) => ({
          id: d.id,
          parentId: d.parentId,
          downloadOnly: d.document?.downloadOnly,
        })),
        extraNodes: ancestorRows,
      });

    if (hiddenIds.has(rootFolder.id)) {
      throw new ApiError({
        code: "forbidden",
        message: "Folder download not permitted",
      });
    }

    const rootFolderCanDownload = folderPermissionMap.get(rootFolder.id);
    if (rootFolderCanDownload !== true) {
      throw new ApiError({
        code: "forbidden",
        message: "Folder download not permitted",
      });
    }

    const permittedFolders = allFolders.filter(
      (folder) =>
        folderPermissionMap.get(folder.id) === true &&
        !hiddenIds.has(folder.id),
    );
    // Paths come from the full room: a permitted folder under a denied one
    // would leak the denied name into the ZIP. Rebase onto the visible tree,
    // then re-anchor at the archive root so the builder's rewrite still holds.
    const rebased = rebaseVisibleFolderPaths(permittedFolders);
    const rootRebased =
      rebased.find((folder) => folder.id === rootFolder.id)?.path ??
      `/${rootFolder.name}`;
    const archiveFolders = rebased.map((folder) => ({
      ...folder,
      path: folder.path.replace(rootRebased, rootPath),
    }));

    const permittedFolderIds = new Set(permittedFolders.map((f) => f.id));

    const downloadableDocuments = allDocuments.filter(
      (doc) =>
        isPlainDownloadableVersion(doc.document?.DocumentVersions[0]) &&
        doc.parentId &&
        permittedFolderIds.has(doc.parentId) &&
        documentPermissionMap.get(doc.id) === true &&
        !hiddenIds.has(doc.id),
    );

    if (downloadableDocuments.length === 0) {
      throw new ApiError({
        code: "not_found",
        message: "No downloadable documents in folder",
      });
    }

    const dataroom = await db.query.dataRoom.findFirst({
      columns: {
        organizationId: true,
        name: true,
      },
      where: { id: dataRoomId },
    });

    if (!dataroom) {
      throw new ApiError({
        code: "not_found",
        message: "Dataroom not found",
      });
    }

    // Proven identity only (see bulkDownload): claimed addresses never
    // attribute audit rows.
    const verifiedViewerEmail = view.verified ? view.viewerEmail : null;
    const { deliveryEmail } = prepareLinkDeliveryEmail({
      viewerEmail: view.viewerEmail,
      notifyEmail,
      emailOptIn,
    });
    const exportTitle = rootFolder.name;

    // No `folderNames` map: ZIP entries are path segments; empty folders fall back to `folder.name`.
    const manifest: DownloadManifest = { items: [] };
    const builder = createZipFolderBuilder({
      rootFolder: { path: rootPath, name: rootFolder.name },
    });
    addPlacementsToZip({
      builder,
      manifest,
      folders: archiveFolders,
      placements: downloadableDocuments.map((doc) => ({
        nodeId: doc.id,
        parentId: doc.parentId,
        documentId: doc.documentId ?? "",
        fileName: doc.document?.name ?? "file",
        version: doc.document?.DocumentVersions[0],
      })),
      sortByName: true,
      // The builder rewrites entries root-relative: the manifest must use the
      // same rewrite or Retry/Recreate rebuilds a different layout.
      manifestDirOf: (folder) =>
        relativeArchivePath(
          { path: rootPath, name: rootFolder.name },
          folder.path,
        ),
    });

    const { orgMetadataSource, watermark } = await prepareLinkZipMeta(
      request,
      view,
      dataroom.organizationId,
    );
    const documentIds = downloadableDocuments
      .map((doc) => doc.documentId)
      .filter((id): id is string => Boolean(id));
    const linkIdValue = view.link.id;
    const linkTypeValue = view.link.linkType;
    const viewerIdValue = view.viewerId ?? view.id;

    return queueZipDownload({
      request,
      builder,
      manifest,
      zipName: rootFolder.name,
      zipFallback: `folder-${rootFolder.id.slice(0, 8)}`,
      emailOptIn: emailOptIn !== false,
      emailTo: emailOptIn !== false && deliveryEmail ? deliveryEmail : null,
      audience: "linkViewer",
      requestArgs: {
        organizationId: dataroom.organizationId,
        requesterType: "VIEWER",
        actorEmail: verifiedViewerEmail ?? null,
        requestedBy: viewerIdValue,
        requesterName: view.viewerName ?? deliveryEmail,
        scopeType: "DATAROOM_FOLDER",
        scopeId: rootFolder.id,
        // The folder's room is known even when the View row has no dataRoomId.
        dataroomId: dataRoomId,
        linkId,
        viewId: view.id,
        linkExpiresAt: view.link.expiresAt ?? null,
        exportTitle,
        watermark,
        documentIds,
        orgMetadataSource,
      },
      onQueued: (reused) => {
        if (reused) return;
        waitUntil(
          emitFolderDownload({
            tx: db,
            organizationId: dataroom.organizationId,
            folder: { id: rootFolder.id, name: rootFolder.name },
            viewer: {
              id: view.viewerId ?? null,
              email: verifiedViewerEmail ?? null,
              name: view.viewerName ?? deliveryEmail,
            },
            link: { id: linkIdValue, link_type: linkTypeValue },
            dataroom: { id: dataRoomId, name: dataroom.name },
            documentIds,
          }).catch((error: unknown) => {
            console.error("Failed to emit folder download:", error);
          }),
        );
      },
    });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export { handleFolderDownload };
