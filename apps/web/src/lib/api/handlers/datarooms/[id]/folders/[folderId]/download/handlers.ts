import { db, type MemberRole } from "@hvelv/db";
import {
  asUserId,
  type OrganizationId,
  type UserId,
} from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import type { RoomRecord } from "@/features/content/server/queries/rooms/room";
import { memberZipEmail } from "@/features/viewer/server/downloads/bulk/queuedZip";
import { type DownloadManifest } from "@/features/viewer/server/downloads/zip/manifest";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { defined } from "@/lib/defined";

import "server-only";

import { NextRequest } from "next/server";
import { waitUntil } from "@vercel/functions";

import { filterAccessibleDocuments } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import {
  addPlacementsToZip,
  queueZipDownload,
} from "@/lib/api/handlers/downloads/zipDownload";
import {
  isPlainDownloadableVersion,
  loadRoomFolderDownloadTree,
} from "@/lib/api/handlers/links/download/roomDownloadContext";
import {
  createZipFolderBuilder,
  relativeArchivePath,
} from "@/lib/storage/bulkZip";
import { metadataToSource } from "@/lib/utils/misc/jsonMetadata";
import { emitFolderDownload } from "@/lib/webhooks/emitOperations";

interface FolderDownloadParams extends RouteParams {
  id: string;
  folderId: string;
}
export interface RoomFolderDownloadArgs {
  organizationId: OrganizationId;
  userId: UserId;
  userEmail: string;
  role: MemberRole;
  organizationMetadata: string | null;
  dataroom: RoomRecord;
  envelopeData: boolean;
}

async function downloadDataroomFolderCore(
  request: NextRequest,
  context: RoomFolderDownloadArgs,
  params: FolderDownloadParams,
) {
  const { id: dataroomId, folderId } = params;
  const dataroom = context.dataroom;
  const { rootFolder, rootPath, allFolders, allDocuments } =
    await loadRoomFolderDownloadTree({
      dataRoomId: dataroomId,
      organizationId: context.organizationId,
      rootFolderId: folderId,
    });
  const accessibleIds = await filterAccessibleDocuments(
    context,
    allDocuments
      .map((doc) => doc.documentId)
      .filter((id): id is string => Boolean(id)),
  );
  const downloadableDocuments = allDocuments.filter(
    (doc) =>
      doc.document &&
      doc.documentId &&
      accessibleIds.has(doc.documentId) &&
      isPlainDownloadableVersion(doc.document.DocumentVersions[0]),
  );
  if (downloadableDocuments.length === 0) {
    throw new ApiError({
      code: "not_found",
      message: "No downloadable documents in folder",
    });
  }
  const builder = createZipFolderBuilder({
    rootFolder: { path: rootPath, name: rootFolder.name },
  });
  // Manifest relativePath MUST equal the final ZIP entry path (same
  // root-relative rewrite the builder applies - see library handler).
  const manifest: DownloadManifest = { items: [] };
  const zipRoot = { path: rootPath, name: rootFolder.name };
  const zipDirOf = (absolutePath: string): string =>
    relativeArchivePath(zipRoot, absolutePath);
  addPlacementsToZip({
    builder,
    manifest,
    folders: allFolders,
    placements: downloadableDocuments.map((doc) => ({
      nodeId: doc.id,
      parentId: doc.parentId,
      documentId: defined(doc.documentId),
      fileName: defined(doc.document).name,
      version: doc.document?.DocumentVersions[0],
    })),
    sortByName: true,
    manifestDirOf: (folder) => zipDirOf(folder.path),
  });

  const deliveryEmail = memberZipEmail(context.userEmail);
  const orgMetadataSource = metadataToSource(context.organizationMetadata);
  const documentIds = downloadableDocuments
    .map((doc) => doc.documentId)
    .filter((id): id is string => Boolean(id));

  // DOWNLOAD_REQUESTED is audited inside requestDownload.
  return queueZipDownload({
    request,
    builder,
    manifest,
    zipName: rootFolder.name,
    zipFallback: `folder-${rootFolder.id.slice(0, 8)}`,
    emailTo: deliveryEmail,
    audience: "teamMember",
    envelopeData: context.envelopeData,
    requestArgs: {
      organizationId: dataroom.organizationId,
      requesterType: "USER",
      requestedBy: context.userId,
      requesterName: context.userEmail,
      scopeType: "DATAROOM_FOLDER",
      scopeId: rootFolder.id,
      dataroomId,
      exportTitle: rootFolder.name,
      watermark: { enabled: false },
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
            id: context.userId,
            email: context.userEmail || null,
            name: context.userEmail || null,
          },
          dataroom: { id: dataroom.id, name: dataroom.name },
          documentIds,
        }).catch((error: unknown) => {
          console.error("Failed to emit folder download:", error);
        }),
      );
    },
  });
}

// Queued-job body is enveloped via the shared zip queue flag.
export async function downloadDataroomFolderV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const dataroomId = routeParam(params, "id");
  const dataroom = await resolveRoomForApiActor(actor, dataroomId, {
    requireQueueable: true,
  });
  return downloadDataroomFolderCore(
    request,
    {
      organizationId: context.organizationId,
      userId: asUserId(actor.userId),
      userEmail: context.userEmail,
      role: actor.role,
      organizationMetadata: context.organization.metadata,
      dataroom,
      envelopeData: true,
    },
    { id: dataroomId, folderId: routeParam(params, "folderId") },
  );
}
