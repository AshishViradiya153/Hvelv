import "server-only";

import { waitUntil } from "@vercel/functions";

import { VIEWER_AUDIT_SOURCE } from "@/features/analytics/shared/audit/auditLogTypes.ts";
import { destRoomId } from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination.ts";
import {
  auditDataroomViewed,
  auditViewerDocDeleted,
  auditViewerDocMoved,
  auditViewerDocRenamed,
  auditViewerDocReplaced,
  auditViewerDocVersionAdded,
  auditViewerFolderRenamed,
  auditViewerFoldersCreated,
  auditViewerFolderTrashed,
} from "@/lib/audit/dataroomViewerAudit";

type Viewer = {
  id: string;
  email: string;
  name?: string | null | undefined;
};

type CollectAudit = {
  organizationId: string;
  linkId: string;
  dataRoomId?: string | null | undefined;
  viewer: Viewer;
  viewId?: string | null | undefined;
  document: { id: string; name: string };
  previousName?: string | undefined;
  req?: Request | undefined;
};

function roomRow(
  ctx: Omit<CollectAudit, "document"> & Partial<Pick<CollectAudit, "document">>,
) {
  const roomId = destRoomId(ctx.dataRoomId);
  if (!roomId) {
    console.warn("[audit-skip] collect viewer audit: no destination room", {
      organizationId: ctx.organizationId,
      linkId: ctx.linkId,
      documentId: ctx.document?.id,
    });
    return null;
  }
  return {
    organizationId: ctx.organizationId,
    dataRoomId: roomId,
    linkId: ctx.linkId,
    viewer: ctx.viewer,
    viewId: ctx.viewId,
    source: VIEWER_AUDIT_SOURCE.collectUpload,
    // Doc helpers guarantee a document; folder helpers ignore the field.
    document: ctx.document as CollectAudit["document"],
    req: ctx.req,
  };
}

export function auditCollectReplace(ctx: CollectAudit): void {
  const row = roomRow(ctx);
  if (!row) return;
  auditViewerDocReplaced({
    ...row,
    ...(ctx.previousName ? { previousName: ctx.previousName } : {}),
  });
}

export function auditCollectVersion(ctx: CollectAudit): void {
  const row = roomRow(ctx);
  if (!row) return;
  auditViewerDocVersionAdded(row);
}

export function auditCollectDelete(ctx: CollectAudit): void {
  const row = roomRow(ctx);
  if (!row) return;
  auditViewerDocDeleted(row);
}

export function auditCollectRename(
  ctx: CollectAudit & { previousName: string },
): void {
  const row = roomRow(ctx);
  if (!row) return;
  auditViewerDocRenamed({
    ...row,
    previousName: ctx.previousName,
  });
}

export function auditCollectFolderCreated(
  ctx: Omit<CollectAudit, "document"> & {
    folder: { id: string; name: string; parentId: string | null };
  },
): void {
  const row = roomRow(ctx);
  if (!row) return;
  waitUntil(auditViewerFoldersCreated({ ...row, folders: [ctx.folder] }));
}

export function auditCollectFolderRenamed(
  ctx: Omit<CollectAudit, "document"> & {
    folder: { id: string; name: string };
    previousName?: string | undefined;
  },
): void {
  const row = roomRow(ctx);
  if (!row) return;
  auditViewerFolderRenamed({
    ...row,
    folder: ctx.folder,
    ...(ctx.previousName ? { previousName: ctx.previousName } : {}),
  });
}

export function auditCollectFolderTrashed(
  ctx: Omit<CollectAudit, "document"> & {
    folder: { id: string; name: string };
  },
): void {
  const row = roomRow(ctx);
  if (!row) return;
  auditViewerFolderTrashed({ ...row, folder: ctx.folder });
}

export function auditCollectMove(
  ctx: CollectAudit & { targetParentId?: string | null | undefined },
): void {
  const row = roomRow(ctx);
  if (!row) return;
  auditViewerDocMoved({
    ...row,
    document: ctx.document,
    targetParentId: ctx.targetParentId ?? null,
  });
}

export function auditCollectRoomOpened(ctx: {
  organizationId: string;
  linkId: string;
  dataRoomId?: string | null | undefined;
  linkName?: string | null | undefined;
  groupId?: string | null | undefined;
  viewId: string;
  viewer: Viewer;
  isInternal?: boolean | undefined;
  req: Request;
}): void {
  const roomId = destRoomId(ctx.dataRoomId);
  if (!roomId) return;
  auditDataroomViewed({
    organizationId: ctx.organizationId,
    dataRoomId: roomId,
    linkId: ctx.linkId,
    linkName: ctx.linkName,
    groupId: ctx.groupId ?? undefined,
    viewId: ctx.viewId,
    viewer: ctx.viewer,
    isInternal: ctx.isInternal,
    source: VIEWER_AUDIT_SOURCE.collectRoomOpen,
    req: ctx.req,
  });
}
