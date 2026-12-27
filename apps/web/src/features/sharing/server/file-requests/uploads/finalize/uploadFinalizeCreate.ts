import "server-only";

import { after } from "next/server";
import { waitUntil } from "@vercel/functions";

import { db } from "@hvelv/db";
import type { StorageTarget } from "@hvelv/object-storage";

import { VIEWER_AUDIT_SOURCE } from "@/features/analytics";
import { isCapError } from "@/features/billing/server";
import {
  createDocument,
  type RoomAuditCapture,
} from "@/features/documents/server";
import { emit } from "@/features/notifications/server";
import {
  chargeViewerLinkQuota,
  ViewerQuotaError,
} from "@/features/sharing/server/file-requests/destination/access/viewerQuotas";
import {
  trackFileRequestUpload,
  viewerNameFromView,
  type FileRequestUploadContext,
} from "@/features/sharing/server/file-requests/uploads/uploadSharedHelpers";
import { safeName } from "@/features/sharing/shared/file-requests/destination/folders/fileName.ts";
import { effectiveViewerParentId } from "@/features/sharing/shared/file-requests/destination/folders/viewerFolderScope.ts";
import { parseParentInput } from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination.ts";
import { isViewerUploadLink } from "@/features/sharing/shared/file-requests/permissions/managePerms.ts";
import {
  ApiError,
  DUPLICATE_NAME_MESSAGE,
  isDuplicateNameError,
} from "@/lib/api/errors";
import { auditTaskSubmissionCreated } from "@/lib/audit/dataroomBoardAudit";
import {
  auditViewerDocsUploaded,
  auditViewerFoldersCreated,
} from "@/lib/audit/dataroomViewerAudit";
import { defined } from "@/lib/defined";
import { keyOrgMatches } from "@/lib/utils/awsRegion";
import { normalizeRelativeFolderPath } from "@/lib/utils/upload/paths";

import {
  type FinalizeFailure,
  type FinalizeSuccess,
} from "../uploadSharedTypes";
import { resolveUploadOwner, validateFileForPlan } from "../uploadValidate";

export async function finalizeFileRequestCreate(
  context: FileRequestUploadContext,
  input: {
    fileName: string;
    contentType: string;
    fileSize: number;
    objectKey: string;
    storageTarget?: StorageTarget | undefined;
    uploadedByViewerId?: string | null | undefined;
    viewId?: string | null | undefined;
    relativePath?: string | null | undefined;
    uploadBatchId?: string | null | undefined;
    targetParentId?: string | null | undefined;
    boardItemId?: string | null | undefined;
  },
): Promise<FinalizeSuccess | FinalizeFailure> {
  const { contentType, fileSize, objectKey } = input;
  const uploadedByViewerId =
    input.uploadedByViewerId ??
    context.uploadedByViewerId ??
    context.visitor?.viewerId ??
    null;
  const viewId =
    input.viewId ?? context.viewId ?? context.visitor?.viewId ?? null;
  const boardItemId = input.boardItemId?.trim() || null;
  const fileName = safeName(input.fileName);
  const directoryFromRelativePath = normalizeRelativeFolderPath(
    input.relativePath,
  );
  if (boardItemId && (!context.toRoom || !context.link.dataRoomId)) {
    return {
      ok: false,
      status: 400,
      code: "bad_request",
      message: "Request uploads require a dataroom destination.",
    };
  }
  // Task-only links (Uploads off) must finish against a request item.
  if (
    context.link.linkType === "DATAROOM_LINK" &&
    !context.link.viewerUploadEnabled &&
    !boardItemId
  ) {
    return {
      ok: false,
      status: 400,
      code: "request_required",
      message: "A request item is required for this upload.",
    };
  }
  if (boardItemId && !uploadedByViewerId) {
    return {
      ok: false,
      status: 400,
      code: "bad_request",
      message: "Request uploads require a verified viewer.",
    };
  }
  // Re-check item; may have closed since TUS create.
  let requestTitle: string | null = null;
  if (boardItemId && context.link.dataRoomId) {
    const { loadUploadTarget } = await import("@/features/datarooms/server");
    const target = await loadUploadTarget({
      boardItemId,
      dataRoomId: context.link.dataRoomId,
      linkId: context.link.id,
      viewerId: uploadedByViewerId ?? undefined,
    });
    if (!target.ok) {
      const status =
        target.code === "request_closed" ||
        target.code === "request_past_due" ||
        target.code === "request_already_submitted"
          ? 409
          : 400;
      return {
        ok: false,
        status,
        code: target.code,
        message: target.message,
      };
    }
    requestTitle = target.target.title;
  }
  if (
    isViewerUploadLink(context.link) &&
    directoryFromRelativePath &&
    !context.link.viewerFolderUploadEnabled
  ) {
    return {
      ok: false,
      status: 403,
      code: "folder_upload_not_allowed",
      message: "Folder uploads are not enabled for this link.",
    };
  }
  if (!keyOrgMatches(context.link.organizationId, objectKey)) {
    return {
      ok: false,
      status: 400,
      code: "invalid_object_key",
      message: "Upload could not be verified for this link.",
    };
  }
  const fileCheck = await validateFileForPlan(
    context,
    fileName,
    contentType,
    fileSize,
  );
  if (!fileCheck.ok) return fileCheck;
  const { contentType: resolvedContentType, type } = fileCheck;
  const { documentOwnerUserId, viewerEmail } = await resolveUploadOwner(
    context.link.organizationId,
    context.documentOwnerUserId,
    uploadedByViewerId,
  );
  const roomAudit: RoomAuditCapture | undefined = context.toRoom
    ? { folderName: null, foldersCreated: [] }
    : undefined;
  let submissionId: string | null = null;
  let submissionReused = false;
  const readSubmissionReused = (): boolean => submissionReused;
  const readSubmissionId = (): string | null => submissionId;
  let document;
  try {
    // Task dest = request folder; bucket falls back to link dest.
    const parsedParent = parseParentInput(input.targetParentId) ?? null;
    const destBase = boardItemId
      ? parsedParent
      : effectiveViewerParentId(parsedParent, context.destinationFolderId);
    // Nested path: leave roomTargetFolderId unset so segments resolve under destBase.
    let roomTargetFolderId: string | null | undefined;
    let destFolderId: string | null;
    if (context.toRoom) {
      if (directoryFromRelativePath) {
        roomTargetFolderId = undefined;
        destFolderId = destBase;
      } else {
        roomTargetFolderId = destBase;
        destFolderId = destBase;
      }
    } else {
      roomTargetFolderId = undefined;
      destFolderId = destBase;
    }
    const isRoomRoot = boardItemId
      ? !destBase
      : Boolean(context.toRoom && !context.destinationFolderId);
    document = await createDocument({
      // A viewer upload: the collect link is the authority for its destination.
      roomActor: null,
      storageTarget: input.storageTarget,
      documentInput: {
        name: fileName,
        key: objectKey,
        storageType: "S3_PATH",
        contentType: resolvedContentType,
        fileSize,
        type: type ?? undefined,
      },
      organizationId: context.link.organizationId,
      ownerId: documentOwnerUserId,
      actorUserId: context.structuralActorUserId,
      destinationFolderId: destFolderId,
      relativePath: directoryFromRelativePath,
      dataRoomId: context.toRoom ? context.link.dataRoomId : null,
      roomTargetFolderId: context.toRoom ? roomTargetFolderId : undefined,
      isRoomRootUpload: isRoomRoot,
      // Collect room dest is room-only - never dual-write LIBRARY.
      libraryVisible: context.toRoom ? false : undefined,
      uploadedByViewerId: uploadedByViewerId ?? null,
      finalizeToRoom: context.toRoom,
      sourceLinkId: context.link.id,
      sourceViewId: viewId,
      roomAudit,
      onCreated: async (tx, created) => {
        if (!uploadedByViewerId) return;
        if (!created.reused) {
          await chargeViewerLinkQuota(tx, {
            organizationId: context.link.organizationId,
            linkId: context.link.id,
            viewerId: uploadedByViewerId,
          });
        }
        if (boardItemId && context.link.dataRoomId) {
          const { createSubmission } =
            await import("@/features/datarooms/server");
          const submission = await createSubmission({
            tx,
            itemId: boardItemId,
            dataRoomId: context.link.dataRoomId,
            documentId: created.id,
            linkId: context.link.id,
            viewerId: uploadedByViewerId,
          });
          submissionId = submission.submissionId;
          submissionReused = submission.reused;
        }
      },
    });
  } catch (createError: unknown) {
    const message =
      createError instanceof Error
        ? createError.message
        : "Failed to save file";
    const isDuplicate = isDuplicateNameError(createError);
    const permanent =
      createError instanceof ViewerQuotaError ||
      isDuplicate ||
      isCapError(createError) ||
      (createError instanceof ApiError &&
        [
          "bad_request",
          "not_found",
          "conflict",
          "unprocessable_entity",
        ].includes(createError.code));
    if (permanent) {
      const { deleteOrphanUpload } =
        await import("@/lib/storage/deleteOrphanUpload");
      await deleteOrphanUpload({
        organizationId: context.link.organizationId,
        key: objectKey,
        label: "collect create",
      });
    }
    if (createError instanceof ViewerQuotaError) {
      // Terminal (409, not retryable 429): the object was deleted above,
      // so a retry would finalize against a missing key.
      return {
        ok: false,
        status: 409,
        code: createError.code,
        message: createError.message,
      };
    }
    // Org out of plan capacity — not a server fault; point them at the link owner.
    if (isCapError(createError)) {
      return {
        ok: false,
        status: 409,
        code: "storage_limit_reached",
        message:
          "This link has reached its document limit. Ask the sender to free up space or upgrade.",
      };
    }
    // Permanent ApiErrors already deleted the object above; map them to
    // terminal statuses (a retryable 500 would finalize a missing key).
    if (createError instanceof ApiError) {
      const terminalStatus =
        createError.code === "bad_request"
          ? 400
          : createError.code === "not_found"
            ? 404
            : createError.code === "conflict"
              ? 409
              : createError.code === "unprocessable_entity"
                ? 422
                : null;
      if (terminalStatus !== null) {
        return {
          ok: false,
          status: terminalStatus,
          code: createError.code,
          message,
        };
      }
    }
    return {
      ok: false,
      status: isDuplicate ? 409 : 500,
      code: isDuplicate ? "duplicate_name" : "document_create_failed",
      message: isDuplicate ? DUPLICATE_NAME_MESSAGE : message,
    };
  }
  const submissionIdNow = readSubmissionId();
  const documentReused = document.reused;
  if (
    boardItemId &&
    uploadedByViewerId &&
    context.link.dataRoomId &&
    submissionIdNow
  ) {
    const boundSubmissionId = submissionIdNow;
    after(() =>
      emit("submission:received", async () => {
        const { notifySubmissionReceived } =
          await import("@/features/notifications/server");
        await notifySubmissionReceived(boundSubmissionId);
      }),
    );
  }
  if (context.toRoom && context.link.dataRoomId && uploadedByViewerId) {
    const audit = roomAudit
      ? {
          folderName: roomAudit.folderName,
          foldersCreated: roomAudit.foldersCreated.map((folder) => ({
            roomFolderId: folder.roomFolderId,
            parentRoomFolderId: folder.parentRoomFolderId,
            name: folder.name,
          })),
        }
      : null;
    waitUntil(
      (async () => {
        try {
          const dataRoomId = defined(context.link.dataRoomId);
          const viewerId = uploadedByViewerId;
          let auditEmail =
            viewerEmail ?? context.restrictedVerifiedEmail ?? null;
          if (!auditEmail) {
            const viewerRow = await db.query.Viewer.findFirst({
              columns: { email: true },
              where: {
                id: viewerId,
                organizationId: context.link.organizationId,
              },
            });
            auditEmail = viewerRow?.email.trim() || null;
          }
          const viewerName = await viewerNameFromView(viewId, context.link.id);
          const auditBase = {
            organizationId: context.link.organizationId,
            dataRoomId,
            linkId: context.link.id,
            viewer: {
              id: viewerId,
              email: auditEmail ?? "unknown@viewer",
              name: viewerName,
            },
            viewId: viewId ?? null,
            source:
              context.link.linkType === "FILE_REQUEST_LINK"
                ? VIEWER_AUDIT_SOURCE.collectUpload
                : VIEWER_AUDIT_SOURCE.dataroomUpload,
            req: context.req,
          };
          if (!documentReused) {
            auditViewerDocsUploaded({
              ...auditBase,
              documents: [
                {
                  id: document.id,
                  name: document.name,
                  folderName: audit?.folderName ?? null,
                  contentType: resolvedContentType,
                  fileSize,
                },
              ],
            });
          }
          if (submissionIdNow && boardItemId && !readSubmissionReused()) {
            auditTaskSubmissionCreated({
              organizationId: context.link.organizationId,
              dataRoomId,
              actor: {
                type: "VIEWER",
                id: viewerId,
                email: auditEmail ?? "unknown@viewer",
                name: viewerName,
              },
              submissionId: submissionIdNow,
              taskId: boardItemId,
              documentId: document.id,
            });
          }
          if (audit && audit.foldersCreated.length > 0) {
            await auditViewerFoldersCreated({
              ...auditBase,
              folders: audit.foldersCreated.map((folder) => ({
                id: folder.roomFolderId,
                name: folder.name,
                parentId: folder.parentRoomFolderId,
              })),
            });
          }
        } catch (error) {
          console.error("Dataroom viewer upload audit failed:", error);
        }
      })(),
    );
  }
  if (context.link.linkType === "FILE_REQUEST_LINK") {
    const { markUploaded } =
      await import("@/features/sharing/server/invitations/recipients/markViewed");
    waitUntil(
      markUploaded({
        linkId: context.link.id,
        viewerEmail,
      }).catch(() => undefined),
    );
  }
  const viewerName = await viewerNameFromView(viewId, context.link.id);
  const batchId = input.uploadBatchId?.trim() || `solo-${objectKey}`;
  await trackFileRequestUpload(context, {
    batchId,
    documentId: document.id,
    documentName: document.name,
    viewerEmail,
    viewerName,
    operation: "create",
    requestTitle,
  });
  return {
    ok: true,
    document: { id: document.id, name: document.name },
  };
}
