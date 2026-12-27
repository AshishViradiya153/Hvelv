"use server";

import { HeadObjectCommand } from "@aws-sdk/client-s3";
import { msg } from "@lingui/core/macro";
import { z } from "zod";

import { and, db, eq, inArray, lt, or } from "@hvelv/db";
import { DocumentVersion } from "@hvelv/db/schema";
import { MAX_TAGS_PER_ENTITY } from "@hvelv/shared/api/schemas/v1-writes";
import {
  dataroomIdSchema,
  documentIdSchema,
  organizationIdSchema,
} from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import {
  assertFeatureAllowed,
  featureAllowed,
} from "@/features/billing/server/assertPlanLimit";
import { actionRoomActor } from "@/features/datarooms/server/rooms/orgAccess";
import { createDocument } from "@/features/documents/server/create/createDocument";
import { queueUnzipProcessing } from "@/features/documents/server/processing/queueTask";
import { markVersionQueuingFailed } from "@/features/documents/server/versions/queueVersionProcessing";
import { findMissingTags } from "@/features/tags/server/findMissingTags";
import { isDocumentAccessible } from "@/lib/api/documentOwnership";
import { fromZodError } from "@/lib/api/errors";
import { PROCESSING_LEASE_MS } from "@/lib/constants/processing";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { deleteOrphanUpload } from "@/lib/storage/deleteOrphanUpload";
import { getOrgS3 } from "@/lib/storage/s3Client";
import { isValidS3Key } from "@/lib/storage/s3Key";
import { TUS_CREATED_BY_METADATA_KEY } from "@/lib/storage/tusMeta";
import { isSupportedArchiveName } from "@/lib/unzip/archiveTypes";
import { rollbackUnzipJob } from "@/lib/unzip/cleanup";
import {
  readUnzipCancelled,
  readUnzipState,
  seedUnzipState,
} from "@/lib/unzip/jobState";
import { errorMessage } from "@/lib/unzip/rejection";
import {
  clearUnzipCancelled,
  markUnzipCancelled,
  primaryVersionProcessing,
  updateUnzipState,
} from "@/lib/unzip/state";
import { isTerminalUnzipStatus, type UnzipJobStatus } from "@/lib/unzip/types";
import { UNZIP_MAX_UPLOAD_BYTES } from "@/lib/unzip/uploadLimit";
import { keyOrgMatches } from "@/lib/utils/awsRegion";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

const unzipActionMessages = {
  zipTooLarge: msg`ZIP file exceeds the 1.5 GB upload limit for auto-unzip.`,
  notAZip: msg`Only zip-family archives are supported for auto-unzip.`,
  uploadNotVerified: msg`The upload could not be verified. Please upload the ZIP again.`,
  jobNotFound: msg`Extraction job not found.`,
  jobAlreadyTerminal: msg`This extraction has already finished and can no longer be cancelled.`,
  jobInProgress: msg`This extraction is still running.`,
} as const;

/** Cancel/retry mutate another member's job (cancel deletes it): only uploader or org owner/admin. */
function canManageUnzipJob(
  ownerId: string | null,
  userId: string,
  role: string | null | undefined,
): boolean {
  return ownerId === userId || role === "owner" || role === "admin";
}

async function recordQueueFailure(opts: {
  versionId: string;
  documentId: string;
  organizationId: string;
  message: string;
}): Promise<void> {
  await markVersionQueuingFailed(opts.versionId, new Error(opts.message));
  await updateUnzipState(
    opts.documentId,
    { status: "FAILED", error: opts.message },
    opts.organizationId,
  );
}

const createUnzipJobSchema = z.object({
  organizationId: organizationIdSchema,
  key: z.string().min(1),
  fileName: z.string().min(1).max(255),
  fileSize: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  contentType: z.string().nullish(),
  destinationFolderId: z.string().nullish(),
  dataRoomId: dataroomIdSchema.nullish(),
  libraryVisible: z.boolean().optional(),
  tagIds: z.array(z.string().trim().min(1)).max(MAX_TAGS_PER_ENTITY).optional(),
});

const documentScopeSchema = z.object({
  organizationId: organizationIdSchema,
  documentId: documentIdSchema,
});

const keySchema = z.object({
  organizationId: organizationIdSchema,
  key: z.string().min(1),
});

export const createUnzipUploadJob = withActionAuthAndOrg<
  z.infer<typeof createUnzipJobSchema>,
  { documentId: string; versionId: string }
>(
  async (
    context: OrgActionContext,
    params: z.infer<typeof createUnzipJobSchema>,
  ): Promise<ActionOutcome<{ documentId: string; versionId: string }>> => {
    const translate = await serverMsgTranslator();
    const m = unzipActionMessages;

    const parsed = createUnzipJobSchema.safeParse(params);
    if (!parsed.success) {
      const zodErrorResponse = fromZodError(parsed.error);
      return { success: false, error: zodErrorResponse.error.message };
    }

    const organizationId = context.organization.id;
    await assertFeatureAllowed(
      organizationId,
      "autoUnzip",
      "Auto-unzip requires the Advanced plan",
    );
    const {
      key,
      fileName,
      fileSize,
      contentType,
      destinationFolderId,
      dataRoomId,
    } = parsed.data;

    if (!isSupportedArchiveName(fileName)) {
      return { success: false, error: translate(m.notAZip) };
    }

    if (fileSize > UNZIP_MAX_UPLOAD_BYTES) {
      return { success: false, error: translate(m.zipTooLarge) };
    }

    // Head the object; never trust client-reported size. Key shape alone is not ownership —
    // only the uploader (or org owner/admin) may adopt the upload into a job.
    if (!isValidS3Key(key) || !keyOrgMatches(organizationId, key)) {
      return { success: false, error: translate(m.uploadNotVerified) };
    }
    let actualSize: number;
    try {
      const { client, config } = await getOrgS3(organizationId, key);
      const head = await client.send(
        new HeadObjectCommand({ Bucket: config.bucket, Key: key }),
      );
      actualSize = head.ContentLength ?? 0;
      if (actualSize > UNZIP_MAX_UPLOAD_BYTES) {
        return { success: false, error: translate(m.zipTooLarge) };
      }
      if (actualSize === 0) {
        return { success: false, error: translate(m.uploadNotVerified) };
      }
      const createdBy = head.Metadata?.[TUS_CREATED_BY_METADATA_KEY];
      const role = context.organizationMember.role;
      if (
        !createdBy ||
        (createdBy !== context.user.id && role !== "owner" && role !== "admin")
      ) {
        return { success: false, error: translate(m.uploadNotVerified) };
      }
    } catch (error) {
      console.error("[unzip] HeadObject failed", {
        organizationId,
        key,
        message: errorMessage(error),
      });
      return { success: false, error: translate(m.uploadNotVerified) };
    }

    const tagIds = [...new Set(parsed.data.tagIds ?? [])];
    if ((await findMissingTags(organizationId, tagIds)).length > 0) {
      return {
        success: false,
        error: "Tag is invalid for this organization",
      };
    }

    // Free the unreferenced object on failure.
    let created: Awaited<ReturnType<typeof createDocument>>;
    try {
      created = await createDocument({
        documentInput: {
          name: fileName,
          key,
          storageType: "S3_PATH",
          contentType: contentType || "application/zip",
          fileSize: actualSize,
          type: "zip",
        },
        organizationId,
        ownerId: context.user.id,
        actorUserId: context.user.id,
        roomActor: actionRoomActor(context),
        destinationFolderId: destinationFolderId ?? null,
        dataRoomId: dataRoomId ?? null,
        isRoomRootUpload: Boolean(dataRoomId && !destinationFolderId),
        libraryVisible: parsed.data.libraryVisible,
        tagIds: tagIds.length > 0 ? tagIds : undefined,
        metadata: { unzip: seedUnzipState(dataRoomId ?? null) },
        auditActor: {
          id: context.user.id,
          name: context.user.name || context.user.email,
          email: context.user.email,
        },
      });
    } catch (error) {
      await deleteOrphanUpload({
        organizationId,
        key,
        label: "unzip upload",
      });
      throw error;
    }

    const primaryVersion = created.versions.find((v) => v.isPrimary);
    if (!primaryVersion) {
      return { success: false, error: translate(m.jobNotFound) };
    }

    enqueueWebhooks(organizationId, created.dispatch);

    const queued = await queueUnzipProcessing(primaryVersion.id);
    if (!queued) {
      await recordQueueFailure({
        versionId: primaryVersion.id,
        documentId: created.id,
        organizationId,
        message: "Failed to queue unzip task",
      });
    }

    return {
      success: true,
      data: { documentId: created.id, versionId: primaryVersion.id },
    };
  },
  { minRole: "member" },
);

export type UnzipUploadStatus = {
  exists: boolean;
  state: {
    status: UnzipJobStatus;
    totalEntries: number;
    extractedFiles: number;
    skippedFiles: number;
    failedFiles: number;
    bytesExtracted: number;
    declaredTotalBytes: number;
    skipped: Array<{ path: string; reason: string }>;
    failed: Array<{ path: string; reason: string }>;
    error: string | null;
    startedAt: string | null;
    updatedAt: string;
    completedAt: string | null;
  } | null;
};

/** Poll endpoint: reconcile metadata blob with version status for effective state. */
export const getUnzipUploadStatus = withActionAuthAndOrg<
  z.infer<typeof documentScopeSchema>,
  UnzipUploadStatus
>(
  async (
    context: OrgActionContext,
    params: z.infer<typeof documentScopeSchema>,
  ): Promise<ActionOutcome<UnzipUploadStatus>> => {
    const parsed = documentScopeSchema.safeParse(params);
    if (!parsed.success) {
      const zodErrorResponse = fromZodError(parsed.error);
      return { success: false, error: zodErrorResponse.error.message };
    }

    const organizationId = context.organization.id;
    const accessible = await isDocumentAccessible({
      organizationId,
      documentId: parsed.data.documentId,
      userId: context.user.id,
      scope: contentScopeForRole(context.role),
    });
    if (!accessible) {
      return {
        success: true,
        data: { exists: false, state: null },
      };
    }

    const doc = await db.query.document.findFirst({
      columns: { metadata: true },
      where: { id: parsed.data.documentId, organizationId },
    });

    if (!doc) {
      return {
        success: true,
        data: { exists: false, state: null },
      };
    }

    const unzip = readUnzipState(doc.metadata);
    if (!unzip) {
      return {
        success: true,
        data: { exists: false, state: null },
      };
    }

    const version = await primaryVersionProcessing(parsed.data.documentId);
    let status = unzip.status;
    let error = unzip.error;
    // Version status wins while the blob is not terminal.
    const reconcilable =
      status === "QUEUED" || status === "RUNNING" || status === "FAILED";
    if (reconcilable && version?.processingStatus === "PROCESSING") {
      status = "RUNNING";
      error = null;
    } else if (reconcilable && version?.processingStatus === "COMPLETED") {
      // PARTIAL jobs also complete their version; never overwrite PARTIAL.
      status = "COMPLETED";
      error = null;
    } else if (
      (status === "RUNNING" || status === "QUEUED") &&
      version?.processingStatus === "FAILED"
    ) {
      status = "FAILED";
      error =
        unzip.error ?? "Extraction was interrupted. Click retry to continue.";
    }

    if (!isTerminalUnzipStatus(status) && readUnzipCancelled(doc.metadata)) {
      // Surface a cancel flag before rollback finishes.
      status = "CANCELLED";
    }

    return {
      success: true,
      data: {
        exists: true,
        state: {
          status,
          totalEntries: unzip.totalEntries,
          extractedFiles: unzip.extractedFiles,
          skippedFiles: unzip.skippedFiles,
          failedFiles: unzip.failedFiles,
          bytesExtracted: unzip.bytesExtracted,
          declaredTotalBytes: unzip.declaredTotalBytes,
          skipped: unzip.skipped,
          failed: unzip.failed,
          error,
          startedAt: unzip.startedAt,
          updatedAt: unzip.updatedAt,
          completedAt: unzip.completedAt,
        },
      },
    };
  },
);

/** Cancel a job; roll back directly if it never started. */
export const cancelUnzipUpload = withActionAuthAndOrg<
  z.infer<typeof documentScopeSchema>,
  void
>(
  async (
    context: OrgActionContext,
    params: z.infer<typeof documentScopeSchema>,
  ): Promise<ActionOutcome<void>> => {
    const translate = await serverMsgTranslator();
    const m = unzipActionMessages;

    const parsed = documentScopeSchema.safeParse(params);
    if (!parsed.success) {
      const zodErrorResponse = fromZodError(parsed.error);
      return { success: false, error: zodErrorResponse.error.message };
    }

    const organizationId = context.organization.id;
    const cancelAccessible = await isDocumentAccessible({
      organizationId,
      documentId: parsed.data.documentId,
      userId: context.user.id,
      scope: contentScopeForRole(context.role),
    });
    const doc = cancelAccessible
      ? await db.query.document.findFirst({
          columns: { metadata: true, originalFilePath: true, ownerId: true },
          where: { id: parsed.data.documentId, organizationId },
        })
      : null;
    if (!doc) {
      return { success: false, error: translate(m.jobNotFound) };
    }
    if (
      !canManageUnzipJob(
        doc.ownerId,
        context.user.id,
        context.organizationMember.role,
      )
    ) {
      return { success: false, error: translate(m.jobNotFound) };
    }

    const unzip = readUnzipState(doc.metadata);
    if (!unzip || isTerminalUnzipStatus(unzip.status)) {
      return { success: false, error: translate(m.jobAlreadyTerminal) };
    }

    const version = await primaryVersionProcessing(parsed.data.documentId);
    if (!version || version.processingStatus === "COMPLETED") {
      return { success: false, error: translate(m.jobAlreadyTerminal) };
    }

    // Conditional flag loses to a job that already finished.
    const flagged = await markUnzipCancelled(parsed.data.documentId);
    if (!flagged) {
      return { success: false, error: translate(m.jobAlreadyTerminal) };
    }

    // Stop an unclaimed job; a claimed one unwinds at its checkpoint.
    const stopped = await db
      .update(DocumentVersion)
      .set({
        // COMPLETED blocks claims (PageProcessingStatus has no CANCELLED).
        processingStatus: "COMPLETED",
        processingError: "Extraction cancelled",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(DocumentVersion.id, version.id),
          inArray(DocumentVersion.processingStatus, ["PENDING", "FAILED"]),
        ),
      )
      .returning({ id: DocumentVersion.id });

    if (stopped.length > 0) {
      await rollbackUnzipJob({
        organizationId,
        zipDocumentId: parsed.data.documentId,
        organizationMetadata: context.organization.metadata,
      });
    }
    return { success: true, data: undefined };
  },
  { minRole: "member" },
);

/** Requeue a failed extraction for the same ZIP document. */
export const retryUnzipUpload = withActionAuthAndOrg<
  z.infer<typeof documentScopeSchema>,
  void
>(
  async (
    context: OrgActionContext,
    params: z.infer<typeof documentScopeSchema>,
  ): Promise<ActionOutcome<void>> => {
    const translate = await serverMsgTranslator();
    const m = unzipActionMessages;

    const parsed = documentScopeSchema.safeParse(params);
    if (!parsed.success) {
      const zodErrorResponse = fromZodError(parsed.error);
      return { success: false, error: zodErrorResponse.error.message };
    }

    const organizationId = context.organization.id;
    const retryAccessible = await isDocumentAccessible({
      organizationId,
      documentId: parsed.data.documentId,
      userId: context.user.id,
      scope: contentScopeForRole(context.role),
    });
    if (!retryAccessible) {
      return { success: false, error: translate(m.jobNotFound) };
    }
    const doc = await db.query.document.findFirst({
      columns: { metadata: true, id: true, ownerId: true },
      where: { id: parsed.data.documentId, organizationId },
    });
    if (!doc) {
      return { success: false, error: translate(m.jobNotFound) };
    }
    if (
      !canManageUnzipJob(
        doc.ownerId,
        context.user.id,
        context.organizationMember.role,
      )
    ) {
      return { success: false, error: translate(m.jobNotFound) };
    }

    const version = await primaryVersionProcessing(parsed.data.documentId);
    if (!version) {
      return { success: false, error: translate(m.jobNotFound) };
    }

    // A FAILED version is a failed job even if the blob still says QUEUED.
    const unzip = readUnzipState(doc.metadata);
    if (!unzip) {
      return { success: false, error: translate(m.jobNotFound) };
    }
    const jobFailed =
      unzip.status === "FAILED" || version.processingStatus === "FAILED";
    const staleProcessing =
      version.processingStatus === "PROCESSING" &&
      version.updatedAt < new Date(Date.now() - PROCESSING_LEASE_MS);
    if (
      !(jobFailed || staleProcessing) ||
      (version.processingStatus === "PROCESSING" && !staleProcessing)
    ) {
      return { success: false, error: translate(m.jobInProgress) };
    }

    if (!(await featureAllowed(organizationId, "autoUnzip"))) {
      return {
        success: false,
        error: "Auto-unzip requires the Advanced plan",
      };
    }

    // Conditional reset prevents two retries from starting one job.
    const reset = await db
      .update(DocumentVersion)
      .set({
        processingStatus: "PENDING",
        processingError: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(DocumentVersion.id, version.id),
          or(
            inArray(DocumentVersion.processingStatus, ["FAILED", "PENDING"]),
            and(
              eq(DocumentVersion.processingStatus, "PROCESSING"),
              lt(
                DocumentVersion.updatedAt,
                new Date(Date.now() - PROCESSING_LEASE_MS),
              ),
            ),
          ),
        ),
      )
      .returning({ id: DocumentVersion.id });
    if (reset.length === 0) {
      return { success: false, error: translate(m.jobInProgress) };
    }

    await clearUnzipCancelled(doc.id);
    await updateUnzipState(
      doc.id,
      {
        ...seedUnzipState(unzip.dataRoomId ?? null),
        createdFolderIds: unzip.createdFolderIds ?? [],
      },
      organizationId,
    );

    const queued = await queueUnzipProcessing(version.id);
    if (!queued) {
      await recordQueueFailure({
        versionId: version.id,
        documentId: doc.id,
        organizationId,
        message: "Failed to queue unzip task",
      });
    }

    return { success: true, data: undefined };
  },
  { minRole: "member" },
);

/** Delete an upload left behind by a failed job creation. */
export const discardUnzipUpload = withActionAuthAndOrg<
  z.infer<typeof keySchema>,
  void
>(
  async (
    context: OrgActionContext,
    params: z.infer<typeof keySchema>,
  ): Promise<ActionOutcome<void>> => {
    const parsed = keySchema.safeParse(params);
    if (!parsed.success) {
      const zodErrorResponse = fromZodError(parsed.error);
      return { success: false, error: zodErrorResponse.error.message };
    }
    const organizationId = context.organization.id;
    const { key } = parsed.data;
    if (!isValidS3Key(key) || !keyOrgMatches(organizationId, key)) {
      return { success: false, error: "Invalid upload key" };
    }
    // Key shape + org prefix are not ownership. TUS uploads carry no Upload
    // row; the uploader is stamped as object metadata at finish, so verify
    // that instead. Only the uploader or an org owner/admin may discard.
    const { client, config } = await getOrgS3(organizationId, key);
    let createdBy: string | undefined;
    try {
      const head = await client.send(
        new HeadObjectCommand({ Bucket: config.bucket, Key: key }),
      );
      createdBy = head.Metadata?.[TUS_CREATED_BY_METADATA_KEY];
    } catch (error) {
      const e = error as {
        name?: string;
        $metadata?: { httpStatusCode?: number };
      };
      if (e.name === "NotFound" || e.$metadata?.httpStatusCode === 404) {
        return { success: true, data: undefined };
      }
      throw error;
    }
    if (!createdBy) {
      return { success: false, error: "Invalid upload key" };
    }
    if (
      !canManageUnzipJob(
        createdBy,
        context.user.id,
        context.organizationMember.role,
      )
    ) {
      return {
        success: false,
        error: "You cannot discard another member's upload",
      };
    }
    await deleteOrphanUpload({ organizationId, key, label: "unzip" });
    return { success: true, data: undefined };
  },
  { minRole: "member" },
);
