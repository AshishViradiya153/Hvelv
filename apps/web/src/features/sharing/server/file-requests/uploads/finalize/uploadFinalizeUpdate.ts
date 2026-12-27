import "server-only";

import { db, eq, type DbOrTx } from "@hvelv/db";
import { document } from "@hvelv/db/schema";
import type { StorageTarget } from "@hvelv/object-storage";

import { featureAllowed, isCapError } from "@/features/billing/server";
import { validateVersionSameCategory } from "@/features/documents/server";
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
import {
  hasManagePerm,
  isViewerUploadLink,
} from "@/features/sharing/shared/file-requests/permissions/managePerms.ts";
import { ApiError, publicErrorMessage } from "@/lib/api/errors";
import { auditTaskSubmissionReopened } from "@/lib/audit/dataroomBoardAudit";
import { andAll } from "@/lib/db/sqlPredicates";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { keyOrgMatches } from "@/lib/utils/awsRegion";
import { normalizeRelativeFolderPath } from "@/lib/utils/upload/paths";

import {
  msgCollectAuth,
  type FinalizeFailure,
  type FinalizeSuccess,
} from "../uploadSharedTypes";
import { validateFileForPlan } from "../uploadValidate";

export async function finalizeFileRequestUpdate(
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
    replaceDocumentId: string;
    updateMode: "replace" | "version";
  },
): Promise<FinalizeSuccess | FinalizeFailure> {
  const { contentType, fileSize, objectKey, replaceDocumentId, updateMode } =
    input;
  // Session only - never trust TUS meta for replace ownership.
  const uploadedByViewerId =
    context.uploadedByViewerId ?? context.visitor?.viewerId ?? null;
  const viewId = context.viewId ?? context.visitor?.viewId ?? null;
  const fileName = safeName(input.fileName);
  const viewerEmail =
    context.restrictedVerifiedEmail ?? context.visitor?.email ?? null;
  if (normalizeRelativeFolderPath(input.relativePath)) {
    return {
      ok: false,
      status: 400,
      code: "bad_request",
      message: "Folder paths are not allowed when updating a file.",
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
  if (!isViewerUploadLink(context.link)) {
    return {
      ok: false,
      status: 403,
      code: "replace_not_allowed",
      message: "Updating uploads is not supported on this link.",
    };
  }
  // Managing submissions is plan-gated at use time too: a downgrade must
  // not keep replace/version usable.
  if (
    !(await featureAllowed(context.link.organizationId, "viewerManagedUploads"))
  ) {
    return {
      ok: false,
      status: 403,
      code: "plan_gate",
      message: "Managing uploads is not available on this plan.",
    };
  }
  const flagOk =
    updateMode === "version"
      ? hasManagePerm(context.link.viewerManagePermissions, "version")
      : hasManagePerm(context.link.viewerManagePermissions, "replace");
  if (!flagOk) {
    return {
      ok: false,
      status: 403,
      code:
        updateMode === "version"
          ? "version_not_allowed"
          : "replace_not_allowed",
      message:
        updateMode === "version"
          ? "Version updates are not enabled for this link."
          : "Replacing uploads is not enabled for this link.",
    };
  }
  if (!uploadedByViewerId) {
    return {
      ok: false,
      status: 401,
      code: "unauthorized",
      message: msgCollectAuth,
    };
  }
  const { loadOwnedDoc } =
    await import("@/features/sharing/server/file-requests/destination/access/viewerSubmissionAuth");
  const owned = await loadOwnedDoc(
    {
      id: context.link.id,
      organizationId: context.link.organizationId,
    },
    uploadedByViewerId,
    replaceDocumentId,
    context.link.dataRoomId,
  );
  if (!owned || owned.isAgreement) {
    return {
      ok: false,
      status: 404,
      code: "not_found",
      message: "Document not found",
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
  // Both update modes replace the bytes — a category change orphans pages either way.
  const categoryCheck = validateVersionSameCategory(
    { contentType: owned.contentType },
    resolvedContentType,
    await serverMsgTranslator(),
  );
  if (!categoryCheck.ok) {
    return {
      ok: false,
      status: 400,
      code: "bad_request",
      message: categoryCheck.message,
    };
  }
  const roomId = context.link.dataRoomId ?? null;
  let requestTitle: string | null = null;
  let reopenedSubmission: { submissionId: string; taskId: string } | null =
    null;
  const readReopenedSubmission = (): {
    submissionId: string;
    taskId: string;
  } | null => reopenedSubmission;
  let submissionRejected = false;
  let updateReplayed = false;
  const readUpdateReplayed = (): boolean => updateReplayed;
  const hasSubmissionRejected = (): boolean => submissionRejected;
  let previousName = owned.name;
  let nextName = previousName;
  let queuedVersion: {
    id: string;
    type: string | null;
    contentType: string | null;
    fileSize: number;
  } | null = null;
  const renameInTransaction = async (tx: DbOrTx) => {
    if (updateMode !== "replace" || fileName === previousName) return;
    const { renameOwnedDoc } =
      await import("@/features/sharing/server/file-requests/destination/access/viewerSubmissionOps");
    const renamed = await renameOwnedDoc({
      tx,
      organizationId: context.link.organizationId,
      documentId: owned.id,
      name: fileName,
      parentId: owned.parentId,
      linkId: context.link.id,
      viewerId: uploadedByViewerId,
      keepExt: false,
      onConflict: "suffix",
    });
    if (renamed.ok) {
      nextName = renamed.name;
    } else {
      console.warn(
        "Collect replace kept prior name after rename failure:",
        owned.id,
        fileName,
        renamed.code,
      );
    }
  };
  try {
    const { markUpdatedForReview } =
      await import("@/features/sharing/server/permissions/syncNewLinkPerms");
    const { addDocumentVersionCore } =
      await import("@/features/documents/server");
    queuedVersion = await db.transaction(async (tx) => {
      // Canonical order: placement advisories before the document row
      // lock, matching renameOwnedDoc inside this same transaction.
      const { lockOwnedDocParents } =
        await import("@/features/sharing/server/file-requests/destination/access/viewerSubmissionOps");
      await lockOwnedDocParents(tx, context.link.organizationId, owned.id);
      const [locked] = await tx
        .select({ id: document.id, name: document.name })
        .from(document)
        .where(
          andAll(
            eq(document.id, owned.id),
            eq(document.organizationId, context.link.organizationId),
            eq(document.status, "active"),
          ),
        )
        .for("update");
      if (!locked)
        throw new ApiError({
          code: "not_found",
          message: "Document not found",
        });
      previousName = locked.name;
      nextName = previousName;
      const existingVersion = await tx.query.DocumentVersion.findFirst({
        columns: { id: true },
        where: { documentId: owned.id, originalFilePath: objectKey },
      });
      if (existingVersion) {
        updateReplayed = true;
        await renameInTransaction(tx);
        return null;
      }
      await markUpdatedForReview(tx, { documentId: owned.id });
      queuedVersion = await addDocumentVersionCore({
        tx,
        documentId: owned.id,
        organizationId: context.link.organizationId,
        createdById: context.structuralActorUserId,
        key: objectKey,
        contentType: resolvedContentType,
        fileSize,
        type,
        originalFileName: fileName,
        makePrimary: true,
        systemActor: true,
        storageTarget: input.storageTarget,
        onCreated: (tx) =>
          chargeViewerLinkQuota(tx, {
            organizationId: context.link.organizationId,
            linkId: context.link.id,
            viewerId: uploadedByViewerId,
          }),
      });
      if (roomId) {
        const { reopenSubmission } =
          await import("@/features/datarooms/server");
        const reopened = await reopenSubmission({
          tx,
          documentId: owned.id,
          dataRoomId: roomId,
          viewerId: uploadedByViewerId,
        });
        if (!reopened.ok) {
          submissionRejected = true;
          throw new ApiError({ code: "conflict", message: reopened.message });
        }
        if (!("skipped" in reopened)) {
          requestTitle = reopened.requestTitle;
          reopenedSubmission = {
            submissionId: reopened.submissionId,
            taskId: reopened.itemId,
          };
        }
      }
      await renameInTransaction(tx);
      return queuedVersion;
    });
  } catch (error) {
    const permanent =
      error instanceof ViewerQuotaError ||
      isCapError(error) ||
      (error instanceof ApiError &&
        [
          "bad_request",
          "not_found",
          "conflict",
          "unprocessable_entity",
        ].includes(error.code));
    if (permanent) {
      const { deleteOrphanUpload } =
        await import("@/lib/storage/deleteOrphanUpload");
      await deleteOrphanUpload({
        organizationId: context.link.organizationId,
        key: objectKey,
        label: "collect replace/version",
      });
    }
    if (error instanceof ViewerQuotaError) {
      // Terminal (409, not retryable 429): the object was deleted above,
      // so a retry would finalize against a missing key.
      return {
        ok: false,
        status: 409,
        code: error.code,
        message: error.message,
      };
    }
    // Permanent failures above already deleted the object; their statuses
    // must be terminal too, or the client retries against a missing object.
    if (isCapError(error)) {
      return {
        ok: false,
        status: 409,
        code: "storage_limit_reached",
        message:
          "This link has reached its document limit. Ask the sender to free up space or upgrade.",
      };
    }
    if (error instanceof ApiError && error.code === "bad_request") {
      return {
        ok: false,
        status: 400,
        code: "bad_request",
        message: publicErrorMessage(
          error,
          "Failed to update file",
          "collect replace/version",
        ),
      };
    }
    if (error instanceof ApiError && error.code === "unprocessable_entity") {
      return {
        ok: false,
        status: 422,
        code: "unprocessable_entity",
        message: publicErrorMessage(
          error,
          "Failed to update file",
          "collect replace/version",
        ),
      };
    }
    const notFound = error instanceof ApiError && error.code === "not_found";
    const conflict = error instanceof ApiError && error.code === "conflict";
    return {
      ok: false,
      status: notFound ? 404 : conflict ? 409 : 500,
      code: notFound
        ? "not_found"
        : conflict && hasSubmissionRejected()
          ? "request_already_submitted"
          : conflict
            ? "conflict"
            : updateMode === "version"
              ? "document_version_failed"
              : "document_replace_failed",
      message: publicErrorMessage(
        error,
        "Failed to update file",
        "collect replace/version",
      ),
    };
  }
  if (queuedVersion) {
    const { queueAfterResponse } = await import("@/features/documents/server");
    await queueAfterResponse(
      [
        {
          versionId: queuedVersion.id,
          type: queuedVersion.type,
          contentType: queuedVersion.contentType,
          fileSize: queuedVersion.fileSize,
        },
      ],
      { organizationId: context.link.organizationId },
    );
  }
  const viewerName = await viewerNameFromView(viewId, context.link.id);
  let auditEmail = viewerEmail;
  if (!auditEmail) {
    const viewerRow = await db.query.Viewer.findFirst({
      columns: { email: true },
      where: {
        id: uploadedByViewerId,
        organizationId: context.link.organizationId,
      },
    });
    auditEmail = viewerRow?.email.trim() || null;
  }
  if (!readUpdateReplayed() && updateMode === "version") {
    const { auditCollectVersion } =
      await import("@/lib/audit/collectViewerAudit");
    auditCollectVersion({
      organizationId: context.link.organizationId,
      linkId: context.link.id,
      dataRoomId: roomId,
      viewer: {
        id: uploadedByViewerId,
        email: auditEmail ?? "unknown@viewer",
        name: viewerName,
      },
      viewId,
      document: { id: owned.id, name: nextName },
      req: context.req,
    });
  } else if (!readUpdateReplayed()) {
    const { auditCollectReplace } =
      await import("@/lib/audit/collectViewerAudit");
    auditCollectReplace({
      organizationId: context.link.organizationId,
      linkId: context.link.id,
      dataRoomId: roomId,
      viewer: {
        id: uploadedByViewerId,
        email: auditEmail ?? "unknown@viewer",
        name: viewerName,
      },
      viewId,
      document: { id: owned.id, name: nextName },
      ...(nextName !== previousName ? { previousName } : {}),
      req: context.req,
    });
  }
  const reopenedNow = readReopenedSubmission();
  if (reopenedNow && roomId) {
    auditTaskSubmissionReopened({
      organizationId: context.link.organizationId,
      dataRoomId: roomId,
      actor: {
        type: "VIEWER",
        id: uploadedByViewerId,
        email: auditEmail ?? "unknown@viewer",
        name: viewerName,
      },
      submissionId: reopenedNow.submissionId,
      taskId: reopenedNow.taskId,
      documentId: owned.id,
    });
  }
  const batchId =
    input.uploadBatchId?.trim() ||
    `${updateMode === "version" ? "version" : "replace"}-${objectKey}`;
  await trackFileRequestUpload(context, {
    batchId,
    documentId: owned.id,
    documentName: nextName,
    viewerEmail: auditEmail,
    viewerName,
    operation: updateMode === "version" ? "version" : "replace",
    requestTitle,
  });
  return {
    ok: true,
    document: { id: owned.id, name: nextName },
  };
}
