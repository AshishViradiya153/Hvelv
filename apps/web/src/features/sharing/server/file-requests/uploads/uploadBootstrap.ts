import "server-only";

import { NextResponse } from "next/server";
import { nanoid } from "nanoid";

import { db, eq } from "@hvelv/db";

import { getOrgPlanKey } from "@/features/billing/server";
import {
  folderInDestTree,
  isViewerOwnedFolderAncestry,
} from "@/features/sharing/server/file-requests/destination/access/viewerFolderAccess";
import { cachedTusLink } from "@/features/sharing/server/file-requests/uploads/cachedTusLink";
import { safeName } from "@/features/sharing/shared/file-requests/destination/folders/fileName.ts";
import { nestedFolderOk } from "@/features/sharing/shared/file-requests/destination/folders/viewerFolderScope.ts";
import { destFolderIdFromLink } from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination.ts";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";
import { buildUploadKey } from "@/lib/storage/s3Key";
import type { JsonObject } from "@/lib/types/jsonValue";
import { TUS_MAX_BYTES } from "@/lib/utils/upload/uppyLimits";

export type ViewerTargetLink = {
  organizationId: string | null | undefined;
  dataRoomId: string | null | undefined;
  fileRequestNodeId: string | null | undefined;
  fileRequestDataRoomNodeId: string | null | undefined;
  linkType?: string | null | undefined;
  viewerFolderUploadEnabled?: boolean | null | undefined;
};

export async function resolveViewerTargetParent(
  link: ViewerTargetLink,
  input: {
    targetParentId: string | null;
    isUpdate: boolean;
    viewerId: string | null;
  },
): Promise<
  | {
      value: string | null;
    }
  | {
      response: NextResponse;
    }
> {
  const fail = (status: number, code: string, error: string) => ({
    response: handleAndReturnError(
      new ApiError({ status, code, message: error }),
    ),
  });
  if (!input.targetParentId) return { value: null };
  if (input.isUpdate) {
    return fail(
      400,
      "bad_request",
      "Target folder cannot be changed when updating a file.",
    );
  }
  const organizationId = defined(link.organizationId);
  const toRoom = Boolean(link.dataRoomId);
  const dataRoomId = link.dataRoomId ?? null;
  const destinationFolderId = destFolderIdFromLink(link);
  const folder = await db.query.node.findFirst({
    columns: {
      id: true,
      parentId: true,
      spaceType: true,
      dataRoomId: true,
      uploadedByViewerId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, input.targetParentId as string),
          eq(t.organizationId, organizationId),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
        ),
    },
  });
  if (!folder) return fail(404, "parent_not_found", "Target folder not found");
  if (toRoom) {
    if (folder.spaceType !== "DATAROOM" || folder.dataRoomId !== dataRoomId) {
      return fail(
        403,
        "parent_not_allowed",
        "Target folder is not in this destination",
      );
    }
  } else if (folder.spaceType !== "LIBRARY") {
    return fail(
      403,
      "parent_not_allowed",
      "Target folder is not in this destination",
    );
  }
  if (
    !nestedFolderOk({
      targetParentId: folder.id,
      destinationFolderId,
      viewerFolderUploadEnabled: Boolean(link.viewerFolderUploadEnabled),
    })
  ) {
    return fail(
      403,
      "folder_upload_not_allowed",
      "Folder uploads are not enabled for this link.",
    );
  }
  if (destinationFolderId) {
    const contained = await folderInDestTree({
      organizationId,
      folderId: folder.id,
      destinationFolderId,
      dataRoomId: toRoom ? dataRoomId : null,
    });
    if (!contained) {
      return fail(
        403,
        "parent_not_allowed",
        "Target folder is not in this destination",
      );
    }
    // Dest root always ok; nested needs viewer-owned ancestry.
    if (folder.id === destinationFolderId) {
      return { value: folder.id };
    }
  }
  if (!input.viewerId) {
    return fail(
      403,
      "parent_not_allowed",
      "Target folder is not in this destination",
    );
  }
  const owned = await isViewerOwnedFolderAncestry({
    organizationId,
    parentId: folder.parentId ?? null,
    uploadedByViewerId: folder.uploadedByViewerId ?? null,
    viewerId: input.viewerId,
    dataRoomId: toRoom ? dataRoomId : null,
  });
  if (!owned) {
    return fail(
      403,
      "parent_not_allowed",
      "Target folder is not in this destination",
    );
  }
  return { value: folder.id };
}

export function buildS3KeyFromLink(
  input: {
    organizationId: string;
    organizationMetadata: string | JsonObject | null | undefined;
  },
  filename: string,
): string {
  const { key } = buildUploadKey({
    organizationId: input.organizationId,
    organizationMetadata: input.organizationMetadata,
    filename: safeName(filename),
    nanoid,
  });
  return key;
}

export async function getTusSessionBootstrap(linkId: string): Promise<{
  maxSizeBytes: number;
  organizationId: string | null;
  organizationMetadata: string | JsonObject | null | undefined;
}> {
  const row = await cachedTusLink(linkId);
  const organizationId = row?.organizationId ?? null;
  // Plan max, clamped: a plan-less org reports 0, which means unlimited.
  let maxSizeBytes = TUS_MAX_BYTES;
  if (organizationId) {
    try {
      const { maxUploadBytes } = await import("@/features/billing");
      const planMax = maxUploadBytes(await getOrgPlanKey(organizationId));
      maxSizeBytes = planMax > 0 ? planMax : TUS_MAX_BYTES;
    } catch (error) {
      console.error("[file-request] plan upload limit lookup failed", error);
      throw error;
    }
  }
  return {
    maxSizeBytes,
    organizationId,
    organizationMetadata: row?.organization?.metadata as
      string | JsonObject | null | undefined,
  };
}
