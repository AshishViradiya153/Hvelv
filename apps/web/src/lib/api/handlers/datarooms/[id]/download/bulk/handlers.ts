import { db, type MemberRole } from "@hvelv/db";

import {
  actorFromApiKey,
  assertNotLinkScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { downloadTree } from "@/features/content/server/queries/rooms/dataroomContentTree";
import { memberZipEmail } from "@/features/viewer/server/downloads/bulk/queuedZip";
import { assertZipItemCount } from "@/features/viewer/server/downloads/request/limits";
import { type DownloadManifest } from "@/features/viewer/server/downloads/zip/manifest";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";

import "server-only";

import { NextRequest } from "next/server";
import { waitUntil } from "@vercel/functions";

import { filterAccessibleDocuments } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import {
  addPlacementsToZip,
  queueZipDownload,
} from "@/lib/api/handlers/downloads/zipDownload";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { createZipFolderBuilder } from "@/lib/storage/bulkZip";
import { metadataToSource } from "@/lib/utils/misc/jsonMetadata";
import { emitRoomDownload } from "@/lib/webhooks/emitOperations";

interface BulkDownloadParams extends RouteParams {
  id: string;
}

export interface BulkDownloadArgs {
  organizationId: string;
  userId: string;
  userEmail: string;
  role: MemberRole;
  organizationMetadata: string | null;
  envelopeData: boolean;
}

export async function bulkDownloadDataroomCore(
  request: NextRequest,
  args: BulkDownloadArgs,
  params: BulkDownloadParams,
) {
  const { id: dataroomId } = params;
  const dataroom = await downloadTree(dataroomId, args.organizationId);

  if (!dataroom) {
    throw new ApiError({
      code: "not_found",
      message: "Dataroom not found",
    });
  }
  const roomAccessibleIds = await filterAccessibleDocuments(
    args,
    dataroom.documents.map((doc) => doc.document.id),
  );
  const downloadableDocuments = dataroom.documents.filter(
    (doc) =>
      roomAccessibleIds.has(doc.document.id) &&
      doc.document.DocumentVersions[0] &&
      doc.document.DocumentVersions[0].type !== "notion" &&
      doc.document.DocumentVersions[0].storageType === "S3_PATH",
  );

  if (downloadableDocuments.length === 0) {
    throw new ApiError({
      code: "not_found",
      message: "No downloadable documents found",
    });
  }
  // Count what goes into the archive (accessible, stored, versioned), not
  // every document in the room - requestDownload re-checks the manifest.
  assertZipItemCount(downloadableDocuments.length);

  const deliveryEmail = memberZipEmail(args.userEmail);
  const exportTitle = dataroom.name;

  const builder = createZipFolderBuilder({
    folderNames: new Map(
      dataroom.folders.map((folder) => [folder.path, folder.name]),
    ),
  });

  const manifest: DownloadManifest = { items: [] };
  addPlacementsToZip({
    builder,
    manifest,
    folders: dataroom.folders,
    placements: downloadableDocuments.map((doc) => ({
      nodeId: doc.id,
      parentId: doc.parentId,
      documentId: doc.document.id,
      fileName: doc.document.name,
      version: doc.document.DocumentVersions[0],
    })),
    sortByName: true,
    manifestDirOf: (folder) => folder.path,
  });

  const orgMetadataSource = metadataToSource(args.organizationMetadata);
  const documentIds = downloadableDocuments.map((doc) => doc.document.id);

  // DOWNLOAD_REQUESTED is audited inside requestDownload.
  return queueZipDownload({
    request,
    builder,
    manifest,
    zipName: dataroom.name,
    zipFallback: `dataroom-${dataroom.id.slice(0, 8)}`,
    emailTo: deliveryEmail,
    audience: "teamMember",
    envelopeData: args.envelopeData,
    requestArgs: {
      organizationId: dataroom.organizationId,
      requesterType: "USER",
      requestedBy: args.userId,
      requesterName: args.userEmail,
      scopeType: "DATAROOM",
      scopeId: dataroom.id,
      dataroomId,
      exportTitle,
      watermark: { enabled: false },
      documentIds,
      orgMetadataSource,
    },
    onQueued: (reused) => {
      if (reused) return;
      waitUntil(
        emitRoomDownload({
          tx: db,
          organizationId: dataroom.organizationId,
          dataroom: { id: dataroom.id, name: dataroom.name },
          viewer: {
            id: args.userId,
            email: args.userEmail || null,
            name: null,
          },
          documentIds,
        }).catch((error: unknown) => {
          console.error("Failed to emit room download:", error);
        }),
      );
    },
  });
}

export async function bulkDownloadDataroomV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  await resolveRoomForApiActor(actor, routeParam(params, "id"), {
    requireQueueable: true,
  });
  // The archive is org-scoped; a link-scoped key could never fetch it back.
  assertNotLinkScoped(actor, "Not found");
  return bulkDownloadDataroomCore(
    request,
    {
      organizationId: context.organizationId,
      userId: actor.userId,
      userEmail: context.userEmail,
      role: actor.role,
      organizationMetadata: context.organization.metadata,
      envelopeData: true,
    },
    { ...params, id: routeParam(params, "id") },
  );
}
