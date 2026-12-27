import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { nanoid } from "nanoid";

import {
  dashboardTusId,
  objectKeyFromTusId,
  withDashboardTusAuth,
} from "@/features/auth/server/flows/tusDashboardOrg";
import { getOrgPlanKey } from "@/features/billing/server/assertPlanLimit";
import {
  isFileAllowedByExtensions,
  planExtensions,
} from "@/features/billing/shared/plans/planFileTypes";
import { maxUploadBytes } from "@/features/billing/shared/plans/resourceLimits";
import type { OrganizationContext } from "@/lib/api/context";
import { ApiError, apiErrorStatus } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { buildAttachmentDisposition } from "@/lib/storage/contentDisposition";
import { buildUploadKey } from "@/lib/storage/s3Key";
import {
  targetFingerprint,
  targetForPath,
  targetMetadata,
} from "@/lib/storage/storageTarget";
import { getTusUploadOrg } from "@/lib/storage/tusContext";
import { TUS_DASHBOARD_PATH } from "@/lib/storage/tusKey";
import {
  TUS_CREATED_BY_METADATA_KEY,
  updateTusS3Metadata,
} from "@/lib/storage/tusMeta";
import { rememberTusSize, rememberTusTarget } from "@/lib/storage/tusSize";
import {
  createTusLocker,
  createTusServer,
  handleTusWebRequest,
  isRetryableTusStatus,
  tusStorageTarget,
  tusUploadBucket,
} from "@/lib/tus/server";
import { keyOrgMatches } from "@/lib/utils/awsRegion";
import { resolveUploadContentType } from "@/lib/utils/file/sanitizeContentType";
import {
  deferredLengthTusError,
  hasConcreteUploadLength,
} from "@/lib/utils/upload/tusLength";
import { TUS_MAX_BYTES } from "@/lib/utils/upload/uppyLimits";

import {
  planSizeRejection,
  rejectApiError,
  type TusRejection,
} from "./tusErrors";

const MAX_FILE_SIZE = TUS_MAX_BYTES;

const locker = createTusLocker({ label: "TUS upload coordination" });

interface UploadMetadata {
  organizationId: string;
  filename: string;
  type?: string | undefined;
}

function validateUploadMetadata(metadata: unknown): UploadMetadata {
  const meta = metadata as Partial<UploadMetadata>;

  if (!meta.organizationId || typeof meta.organizationId !== "string") {
    throw new ApiError({
      code: "bad_request",
      message: "organizationId is required in metadata",
    });
  }

  if (!meta.filename || typeof meta.filename !== "string") {
    throw new ApiError({
      code: "bad_request",
      message: "filename is required in metadata",
    });
  }

  return {
    organizationId: meta.organizationId,
    filename: meta.filename,
    type: meta.type,
  };
}

async function planFileRejection(
  organizationId: string,
  fileName: string,
  contentType: string | null | undefined,
): Promise<TusRejection | null> {
  const allowed = planExtensions(await getOrgPlanKey(organizationId));
  if (
    isFileAllowedByExtensions({ name: fileName, type: contentType }, allowed)
  ) {
    return null;
  }
  return { status_code: 403, body: "This file type is not allowed" };
}

const tusUploadServer = createTusServer({
  path: TUS_DASHBOARD_PATH,
  // Plan transport ceiling; @tus/server treats 0 as unlimited.
  maxSize: async () => {
    const snap = getTusUploadOrg();
    if (!snap?.organizationId) return MAX_FILE_SIZE;
    try {
      const max = maxUploadBytes(await getOrgPlanKey(snap.organizationId));
      return max > 0 ? max : MAX_FILE_SIZE;
    } catch {
      return MAX_FILE_SIZE;
    }
  },
  ...(locker !== undefined ? { locker } : {}),
  errorHandling: {
    fallbackBody: (status) =>
      status === 500 ? "Internal Server Error" : "Upload rejected",
    logLabel: "TUS upload error",
  },
  hooks: {
    async onUploadCreate(_req, upload) {
      const snap = getTusUploadOrg();
      if (!snap?.organizationId) {
        throw Object.assign(new Error("Organization context missing"), {
          status_code: 401,
          body: "Organization context missing",
        });
      }
      let validatedMetadata: UploadMetadata;
      try {
        validatedMetadata = validateUploadMetadata(upload.metadata);
      } catch (error) {
        throw error instanceof ApiError
          ? rejectApiError(error)
          : Object.assign(new Error("Invalid upload metadata"), {
              status_code: 400,
              body: "Invalid upload metadata",
            });
      }
      if (snap.organizationId !== validatedMetadata.organizationId) {
        throw Object.assign(new Error("Invalid organizationId for upload"), {
          status_code: 403,
          body: "Invalid organizationId for upload",
        });
      }
      // Deferred length would bypass the create-time plan check.
      if (!hasConcreteUploadLength(upload.size)) {
        throw Object.assign(
          new Error("Upload-Length is required"),
          deferredLengthTusError(),
        );
      }
      const sizeRejection = await planSizeRejection(
        snap.organizationId,
        upload.size,
      );
      if (sizeRejection) {
        // tus aborts the request and echoes `status_code`/`body` to the client.
        throw Object.assign(new Error(sizeRejection.body), sizeRejection);
      }
      const fileRejection = await planFileRejection(
        snap.organizationId,
        validatedMetadata.filename,
        validatedMetadata.type,
      );
      if (fileRejection) {
        throw Object.assign(new Error(fileRejection.body), fileRejection);
      }
      const target = targetForPath({
        organizationId: snap.organizationId,
        organizationMetadata: snap.organizationMetadata ?? null,
        filePath: upload.id,
      });
      // Persist for string-id store ops (PATCH/read carry no Upload object)
      // and for the finalize executors.
      await rememberTusTarget(upload.id, targetMetadata(target));
      return {
        metadata: {
          ...(upload.metadata ?? {}),
          storageTarget: targetMetadata(target),
        },
      };
    },
    namingFunction(_req, metadata) {
      let parsed: ReturnType<typeof validateUploadMetadata>;
      try {
        parsed = validateUploadMetadata(metadata);
      } catch (error) {
        throw error instanceof ApiError ? rejectApiError(error) : error;
      }
      const { organizationId, filename } = parsed;
      const snap = getTusUploadOrg();
      if (!snap?.organizationId) {
        throw rejectApiError(
          new ApiError({
            code: "unauthorized",
            message: "Organization context missing",
          }),
        );
      }
      if (snap.organizationId !== organizationId) {
        throw rejectApiError(
          new ApiError({
            code: "forbidden",
            message: "Invalid organizationId for upload",
          }),
        );
      }

      const { key } = buildUploadKey({
        organizationId,
        organizationMetadata: snap.organizationMetadata ?? null,
        filename,
        nanoid,
      });
      return key;
    },
    getFileIdFromRequest(req) {
      const encoded = dashboardTusId(req.url);
      if (!encoded) {
        throw rejectApiError(
          new ApiError({
            code: "bad_request",
            message: "File ID not found in URL",
          }),
        );
      }
      let objectKey: string;
      try {
        objectKey = objectKeyFromTusId(encoded);
      } catch (error) {
        throw error instanceof ApiError ? rejectApiError(error) : error;
      }
      const snap = getTusUploadOrg();
      if (
        !snap?.organizationId ||
        !keyOrgMatches(snap.organizationId, objectKey)
      ) {
        throw rejectApiError(
          new ApiError({
            code: "forbidden",
            message: "Upload does not belong to this organization",
          }),
        );
      }
      return objectKey;
    },
    async onUploadFinish(_req, upload) {
      let target: ReturnType<typeof tusStorageTarget>;
      let organizationId: string | undefined;
      try {
        const metadata = upload.metadata || {};
        const validatedMetadata = validateUploadMetadata(metadata);
        target = tusStorageTarget(upload);
        if (!target) {
          throw new ApiError({
            code: "internal_server_error",
            message: "Upload storage target is missing",
          });
        }
        const contentType = resolveUploadContentType({
          declaredType: validatedMetadata.type,
          fileName: validatedMetadata.filename,
        });
        const contentDisposition = buildAttachmentDisposition(
          validatedMetadata.filename,
        );

        const objectKey = upload.id;
        const snap = getTusUploadOrg();
        if (
          !snap?.organizationId ||
          !keyOrgMatches(snap.organizationId, objectKey)
        ) {
          throw new ApiError({
            code: "forbidden",
            message: "Upload does not belong to this organization",
          });
        }
        organizationId = snap.organizationId;

        const authoritativeTarget = targetForPath({
          organizationId: snap.organizationId,
          organizationMetadata: snap.organizationMetadata ?? null,
          filePath: upload.id,
        });
        if (
          targetFingerprint(target) !== targetFingerprint(authoritativeTarget)
        ) {
          // Terminal for this upload: reclaim the object from the stamped
          // bucket now, or it leaks (sweeps only target current configs).
          try {
            const { deleteOrphanUpload } =
              await import("@/lib/storage/deleteOrphanUpload");
            await deleteOrphanUpload({
              organizationId: snap.organizationId,
              key: objectKey,
              label: "upload storage target changed",
              target,
            });
          } catch (cleanupError) {
            console.warn(
              `Failed to reclaim target-changed upload ${objectKey}:`,
              cleanupError,
            );
          }
          throw new ApiError({
            code: "forbidden",
            message: "Upload storage target changed during upload",
          });
        }

        const uploadBucket = tusUploadBucket(upload);
        if (!uploadBucket) {
          throw new ApiError({
            code: "internal_server_error",
            message: "Upload bucket not found in storage",
          });
        }

        // Authoritative plan gate: the S3 offset cannot be under-reported.
        const fileRejection = await planFileRejection(
          organizationId,
          validatedMetadata.filename,
          contentType,
        );
        if (fileRejection) {
          try {
            const { deleteOrphanUpload } =
              await import("@/lib/storage/deleteOrphanUpload");
            await deleteOrphanUpload({
              organizationId,
              key: objectKey,
              label: "blocked file type upload",
              target,
            });
          } catch (cleanupError) {
            console.warn(
              `Failed to reclaim blocked upload ${objectKey}:`,
              cleanupError,
            );
          }
          return fileRejection;
        }

        const oversize = await planSizeRejection(organizationId, upload.offset);
        // Terminal rejections (413) reclaim the object; a 503 from a failed
        // plan check is retryable, so the completed object must survive for
        // the client's retry.
        if (oversize && oversize.status_code >= 500) return oversize;
        if (oversize) {
          // Best-effort reclaim; must never replace the 413 with a 500.
          try {
            const { deleteOrphanUpload } =
              await import("@/lib/storage/deleteOrphanUpload");
            await deleteOrphanUpload({
              organizationId,
              key: objectKey,
              label: "oversize upload",
              target,
            });
          } catch (cleanupError) {
            console.warn(
              `Failed to reclaim oversize upload ${objectKey}:`,
              cleanupError,
            );
          }
          return oversize;
        }

        await rememberTusSize(objectKey, upload.offset);
        await rememberTusTarget(objectKey, targetMetadata(target));

        await updateTusS3Metadata(
          organizationId,
          objectKey,
          uploadBucket,
          contentType,
          contentDisposition,
          target,
          snap.userId
            ? { [TUS_CREATED_BY_METADATA_KEY]: snap.userId }
            : undefined,
        );

        return {};
      } catch (error) {
        // Reclaim only on terminal failures. Retryable errors (5xx, 408,
        // 429) keep the completed object so the client retry can finalize
        // the same upload instead of restarting from zero.
        const errorStatus =
          error instanceof ApiError ? apiErrorStatus(error) : 500;
        const retryable = isRetryableTusStatus(errorStatus);
        if (
          target &&
          organizationId &&
          !retryable &&
          !(error instanceof ApiError && error.code === "forbidden")
        ) {
          try {
            const { deleteOrphanUpload } =
              await import("@/lib/storage/deleteOrphanUpload");
            await deleteOrphanUpload({
              organizationId,
              key: upload.id,
              label: "dashboard finalize failed",
              target,
            });
          } catch (cleanupError) {
            console.warn(
              `Failed to reclaim upload ${upload.id} after finalize failure:`,
              cleanupError,
            );
          }
        }
        if (error instanceof ApiError) {
          const status = apiErrorStatus(error);
          if (status < 500) return { status_code: status, body: error.message };
        }
        console.error("Error updating file metadata:", error);
        return { status_code: 500, body: "Failed to finalize upload" };
      }
    },
  },
});

/** Charged per logical upload, not per PATCH. */
const TUS_CREATE_LIMIT = { bucket: "tus-dashboard", limit: 200 };
const TUS_CHUNK_LIMIT = { bucket: "tus-dashboard-chunk", limit: 2_000 };

function tusRateLimitFor(method: string) {
  return method === "POST" ? TUS_CREATE_LIMIT : TUS_CHUNK_LIMIT;
}

async function handleTus(
  req: NextRequest,
  context: OrganizationContext,
): Promise<NextResponse> {
  // Clients never GET an upload (HEAD probes resume state); tus GET would
  // serve the finished object's bytes to any org member holding the id.
  if (req.method === "GET") {
    throw new ApiError({
      code: "method_not_allowed",
      message: "Method not allowed",
    });
  }
  const org = context.organization;
  const rateLimit = tusRateLimitFor(req.method);
  await enforcePublicRateLimit({
    request: req,
    bucket: rateLimit.bucket,
    limit: rateLimit.limit,
    windowSeconds: 60,
    secondaryId: context.organizationId,
  });

  return handleTusWebRequest({
    server: tusUploadServer,
    req,
    organization: {
      organizationId: org.id,
      organizationMetadata: org.metadata ?? null,
      userId: context.userId,
    },
  });
}

export const handler = withDashboardTusAuth(handleTus);
