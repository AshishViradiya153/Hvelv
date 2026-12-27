import "server-only";

import { NextRequest } from "next/server";
import { waitUntil } from "@vercel/functions";

import { db } from "@hvelv/db";

import { folderPathResolver } from "@/features/content/server/queries/folders/scope/folderPaths";
import { rebaseVisibleFolderPaths } from "@/features/content/shared/exports/indexFileRows";
import { roomIsArchived } from "@/features/datarooms/server/rooms/archiveGate";
import {
  assertZipItemCount,
  ZIP_MAX_ITEMS,
} from "@/features/viewer/server/downloads/request/limits";
import { assertLinkDownloadAccess } from "@/features/viewer/server/downloads/request/linkDownloadAccess";
import { type DownloadManifest } from "@/features/viewer/server/downloads/zip/manifest";
import { parseBulkDownload } from "@/features/viewer/server/view/schemas/linkDownloadSchema";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import {
  addPlacementsToZip,
  queueZipDownload,
} from "@/lib/api/handlers/downloads/zipDownload";
import {
  isPlainDownloadableVersion,
  prepareLinkDeliveryEmail,
  prepareLinkZipMeta,
  resolveLinkDownloadVisibility,
  roomViewQuery,
} from "@/lib/api/handlers/links/download/roomDownloadContext";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";
import { createZipFolderBuilder } from "@/lib/storage/bulkZip";
import { emitRoomDownload } from "@/lib/webhooks/emitOperations";

function isMatchingDownloadRoom(params: {
  viewDataRoomId: string | null;
  resolvedRoomId: string;
  linkDataRoomId: string | null;
  roomOrganizationId: string;
  linkOrganizationId: string;
}): boolean {
  return (
    params.viewDataRoomId === params.resolvedRoomId &&
    params.linkDataRoomId === params.resolvedRoomId &&
    params.roomOrganizationId === params.linkOrganizationId
  );
}

async function handlePostBulkDownload(request: NextRequest) {
  try {
    await enforcePublicRateLimit({
      request,
      bucket: "links-download-bulk",
      limit: 10,
      windowSeconds: 60,
    });
    const parsed = parseBulkDownload(await readJsonBody(request));
    if (!parsed.ok) {
      throw new ApiError({ code: "bad_request", message: parsed.error });
    }
    const {
      linkId,
      viewId,
      notifyEmail,
      assetToken: bodyAssetToken,
      emailOptIn,
    } = parsed.data;
    if (!linkId || !viewId) {
      throw new ApiError({
        code: "bad_request",
        message: "linkId and viewId are required",
      });
    }
    const viewRow = await db.query.View.findFirst(
      roomViewQuery(viewId, linkId),
    );
    if (viewRow?.dataRoom?.nodes.length) {
      assertZipItemCount(viewRow.dataRoom.nodes.length);
    }
    const folderNodes = viewRow?.dataRoom
      ? await db.query.node.findMany({
          columns: { id: true, name: true, parentId: true },
          where: {
            dataRoomId: viewRow.dataRoom.id,
            spaceType: "DATAROOM",
            nodeType: "FOLDER",
            status: "active",
          },
          limit: ZIP_MAX_ITEMS + 1,
        })
      : [];
    if (folderNodes.length) assertZipItemCount(folderNodes.length);
    const roomFolderPathOf = folderPathResolver(folderNodes);

    const view = viewRow
      ? {
          ...viewRow,
          link: viewRow.Link
            ? {
                ...viewRow.Link,
                domain: viewRow.Link.Domain,
              }
            : null,
          dataRoom: viewRow.dataRoom
            ? {
                ...viewRow.dataRoom,
                folders: folderNodes.map((folder) => ({
                  id: folder.id,
                  name: folder.name,
                  path: roomFolderPathOf(folder.id),
                  parentId: folder.parentId,
                })),
                documents: viewRow.dataRoom.nodes.map((doc) => ({
                  id: doc.id,
                  parentId: doc.parentId,
                  document: doc.document
                    ? {
                        ...doc.document,
                        versions: doc.document.DocumentVersions,
                      }
                    : null,
                })),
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

    if (!view.dataRoom) {
      throw new ApiError({
        code: "not_found",
        message: "Dataroom not found",
      });
    }

    // A link moved rooms since the view was created must not keep exporting the old room.
    if (
      !isMatchingDownloadRoom({
        viewDataRoomId: view.dataRoomId,
        resolvedRoomId: view.dataRoom.id,
        linkDataRoomId: view.link.dataRoomId,
        roomOrganizationId: view.dataRoom.organizationId,
        linkOrganizationId: view.link.organizationId,
      })
    ) {
      throw new ApiError({
        code: "not_found",
        message: "Dataroom does not match this view",
      });
    }

    await assertLinkDownloadAccess({
      request,
      linkId,
      viewId,
      assetToken: bodyAssetToken,
      view,
      link: view.link,
      organizationId: view.link.organizationId,
      roomArchived: roomIsArchived(view.dataRoom),
    });

    let downloadFolders = view.dataRoom.folders;
    let downloadDocuments = view.dataRoom.documents;

    const { documentPermissionMap, folderPermissionMap, hiddenIds } =
      await resolveLinkDownloadVisibility({
        linkId: view.link.id,
        dataRoomId: view.dataRoom.id,
        audienceType: view.link.audienceType,
        viewGroupId: view.groupId,
        linkGroupId: view.link.groupId,
        linkAllowDownload: view.link.allowDownload === true,
        folders: view.dataRoom.folders,
        documents: view.dataRoom.documents.map((d) => ({
          id: d.id,
          parentId: d.parentId,
          downloadOnly: d.document?.downloadOnly,
        })),
      });

    downloadFolders = downloadFolders.filter(
      (folder) =>
        folderPermissionMap.get(folder.id) === true &&
        !hiddenIds.has(folder.id),
    );
    // Paths are computed over the whole room: a permitted folder under a
    // denied one would leak the denied name into the ZIP layout. Rebase onto
    // the visible tree (same rule as the index-file exports).
    const rebasedPathById = new Map(
      rebaseVisibleFolderPaths(downloadFolders).map((folder) => [
        folder.id,
        folder.path,
      ]),
    );
    downloadFolders = downloadFolders.map((folder) => ({
      ...folder,
      path: rebasedPathById.get(folder.id) ?? folder.path,
    }));

    downloadDocuments = downloadDocuments.filter(
      (doc) => documentPermissionMap.get(doc.id) === !hiddenIds.has(doc.id),
    );

    const permittedFolderIds = new Set(downloadFolders.map((f) => f.id));
    downloadDocuments = downloadDocuments.filter(
      (doc) => !doc.parentId || permittedFolderIds.has(doc.parentId),
    );

    const downloadableDocuments = downloadDocuments.filter((doc) =>
      isPlainDownloadableVersion(doc.document?.versions[0]),
    );

    if (downloadableDocuments.length === 0) {
      throw new ApiError({
        code: "not_found",
        message: "No downloadable documents found",
      });
    }

    // Audit/webhook attribution uses the session-proven email only: on
    // email-collected-but-unverified links viewerEmail is the claimed
    // address. The delivery address below remains for sending, not identity.
    const verifiedViewerEmail = view.verified ? view.viewerEmail : null;
    const { deliveryEmail } = prepareLinkDeliveryEmail({
      viewerEmail: view.viewerEmail,
      notifyEmail,
      emailOptIn,
    });
    const exportTitle = view.dataRoom.name;

    // Download is counted only after the ZIP job queues — builder/trigger failures don't count.

    const manifest: DownloadManifest = { items: [] };
    const builder = createZipFolderBuilder({
      folderNames: new Map(
        downloadFolders.map((folder) => [folder.path, folder.name]),
      ),
    });
    addPlacementsToZip({
      builder,
      manifest,
      folders: downloadFolders,
      placements: downloadableDocuments.map((doc) => ({
        nodeId: doc.id,
        parentId: doc.parentId,
        documentId: doc.document?.id ?? "",
        fileName: doc.document?.name ?? "",
        version: doc.document?.versions[0],
      })),
      sortByName: true,
      manifestDirOf: (folder) => folder.path,
    });

    const organizationId = view.dataRoom.organizationId;
    const { orgMetadataSource, watermark } = await prepareLinkZipMeta(
      request,
      view,
      organizationId,
    );
    const documentIds = downloadableDocuments.map(
      (doc) => doc.document?.id ?? "",
    );

    const roomId = view.dataRoom.id;
    const roomName = view.dataRoom.name;
    const linkIdValue = view.link.id;
    const linkTypeValue = view.link.linkType;
    return queueZipDownload({
      request,
      builder,
      manifest,
      zipName: view.dataRoom.name,
      zipFallback: `dataroom-${view.dataRoom.id.slice(0, 8)}`,
      emailOptIn: emailOptIn !== false,
      emailTo: emailOptIn !== false && deliveryEmail ? deliveryEmail : null,
      audience: "linkViewer",
      requestArgs: {
        organizationId,
        requesterType: "VIEWER",
        actorEmail: verifiedViewerEmail ?? null,
        requestedBy: view.viewerId ?? view.id,
        requesterName: view.viewerName ?? deliveryEmail,
        scopeType: "DATAROOM",
        scopeId: view.dataRoom.id,
        // The link's room is known even when the View row has no dataRoomId;
        // a null job room loses the download from every room-scoped report.
        dataroomId: view.dataRoom.id,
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
          emitRoomDownload({
            tx: db,
            organizationId,
            dataroom: { id: roomId, name: roomName },
            link: { id: linkIdValue, link_type: linkTypeValue },
            viewer: {
              id: view.viewerId ?? null,
              email: verifiedViewerEmail ?? null,
              name: view.viewerName ?? deliveryEmail,
            },
            documentIds,
          }).catch((error: unknown) => {
            console.error("Failed to emit room download:", error);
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

export { handlePostBulkDownload };
