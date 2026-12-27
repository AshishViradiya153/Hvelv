import "server-only";

import { NextRequest, NextResponse } from "next/server";
import type { Upload } from "@tus/server";
import { ERRORS } from "@tus/utils";

import { db } from "@hvelv/db";

import {
  DATAROOM_SESSION_COOKIE,
  setDataroomSessionCookie,
  touchDataroomSession,
} from "@/features/datarooms/server/rooms/session";
import {
  COLLECT_SESSION_COOKIE,
  setCollectSessionCookie,
  touchCollectSession,
} from "@/features/sharing/server/file-requests/sessions/session";
import { cachedTusLink } from "@/features/sharing/server/file-requests/uploads/cachedTusLink";
import {
  ensureTusPending,
  rememberValidatedTusPending,
  type TusPending,
} from "@/features/sharing/server/file-requests/uploads/ensureTusPending";
import { replaceSessionViewer } from "@/features/sharing/server/file-requests/uploads/replaceSession";
import {
  fileNameFromTusMetadata,
  parseParentNodeIdInput,
  parseTusCreateInput,
  resolvePendingFileUpdate,
} from "@/features/sharing/server/file-requests/uploads/tusMeta";
import {
  forgetTusPending,
  getTusPending,
  type TusPendingContext,
} from "@/features/sharing/server/file-requests/uploads/tusPending";
import {
  buildS3KeyFromLink,
  finalizeFileRequestUpload,
  getTusSessionBootstrap,
  resolveViewerTargetParent,
  validateFileRequestUpload,
  validateTusCreate,
} from "@/features/sharing/server/file-requests/uploads/uploadShared";
import { assertChunkSession } from "@/lib/api/handlers/file-request/tusChunkSession";
import { isPartitionedEmbedContext } from "@/lib/api/httpOnlyCookie";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { parseUploadBatchId } from "@/lib/emails/uploadBatch";
import { createLruCache } from "@/lib/lru";
import { buildAttachmentDisposition } from "@/lib/storage/contentDisposition";
import { MultiRegionS3Store } from "@/lib/storage/regionStore";
import { targetForPath, targetMetadata } from "@/lib/storage/storageTarget";
import type { TusUploadOrg } from "@/lib/storage/tusContext";
import {
  decodeTusId,
  tusFileRequestPath,
  tusIdFromUrl,
} from "@/lib/storage/tusKey";
import { updateTusS3Metadata } from "@/lib/storage/tusMeta";
import {
  createTusLocker,
  createTusServer,
  handleTusWebRequest,
  isRetryableTusStatus,
  tusStorageTarget,
  tusUploadBucket,
  type TusFinishOutcome,
} from "@/lib/tus/server";
import { throwTusError, type TusProtocolError } from "@/lib/tusErrors";
import type { JsonObject } from "@/lib/types/jsonValue";
import { keyOrgMatches, orgIdFromTusObjectKey } from "@/lib/utils/awsRegion";
import { resolveUploadContentType } from "@/lib/utils/file/sanitizeContentType";
import {
  deferredLengthTusError,
  hasConcreteUploadLength,
} from "@/lib/utils/upload/tusLength";
import { TUS_MAX_BYTES } from "@/lib/utils/upload/uppyLimits";
import { emitWebhook } from "@/lib/webhooks/emit";

type TusBootstrap = Awaited<ReturnType<typeof getTusSessionBootstrap>>;

const COLLECT_COOKIE_RE = new RegExp(
  `(?:^|;\\s*)${COLLECT_SESSION_COOKIE}=([^;]+)`,
);

const BOOTSTRAP_CACHE_MAX = 64;
const BOOTSTRAP_TTL_MS = 15_000;

const bootstrapCache = createLruCache<TusBootstrap>({
  max: BOOTSTRAP_CACHE_MAX,
});

async function getBootstrapCached(linkId: string): Promise<TusBootstrap> {
  const cached = bootstrapCache.get(linkId);
  if (cached) return cached;
  const value = await getTusSessionBootstrap(linkId);
  bootstrapCache.set(linkId, value, { ttlMs: BOOTSTRAP_TTL_MS });
  return value;
}

function tryExtractTusUploadId(
  req: NextRequest,
  linkId: string,
): string | null {
  const encoded = tusIdFromUrl(req.url, tusFileRequestPath(linkId));
  if (!encoded) return null;
  return decodeTusId(encoded);
}

const locker = createTusLocker({
  label: "file-request TUS upload coordination",
  acquireLockTimeout: 120_000,
  warnWhenUnconfigured: true,
});

const sharedDatastore = new MultiRegionS3Store();

type TusHookError = {
  status_code?: number;
  body?: string;
  message?: string;
};

async function resolveOrgFromObjectKey(
  linkId: string,
  objectKey: string,
): Promise<{
  organizationId: string;
  metadata: string | JsonObject | null | undefined;
} | null> {
  const organizationId = orgIdFromTusObjectKey(objectKey);
  if (!organizationId) return null;
  const linkRow = await cachedTusLink(linkId);
  if (!linkRow?.organization || linkRow.organizationId !== organizationId) {
    return null;
  }
  return {
    organizationId,
    metadata: linkRow.organization.metadata as
      string | JsonObject | null | undefined,
  };
}

async function throwFromEnsureTusPending(
  result: TusPending,
): Promise<TusPendingContext> {
  if (result.ok) return result.pending;
  if (result.reason === "not_found") throwTusError(ERRORS.FILE_NOT_FOUND);
  throwTusError(await validationTusError(result.response));
}

function getTusContentType(
  metadata: Record<string, unknown> | undefined,
  fileName: string,
): string {
  const filetype = metadata?.["filetype"];
  const declared =
    typeof filetype === "string" && filetype.trim().length > 0
      ? filetype.trim()
      : typeof metadata?.["type"] === "string" &&
          metadata["type"]["trim"]()["length"] > 0
        ? metadata["type"]["trim"]()
        : null;
  return resolveUploadContentType({
    declaredType: declared,
    fileName,
  });
}

const STATUS_CODE: Record<number, string> = {
  400: "bad_request",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  413: "payload_too_large",
  429: "rate_limit_exceeded",
};

/** Every refusal this route makes reaches the tus client as the REST envelope. */
function tusFinishError(
  status: number,
  message: string,
  code?: string,
): TusHookError {
  const statusCode = status >= 400 && status <= 599 ? status : 500;
  return {
    status_code: statusCode,
    body: JSON.stringify({
      error: {
        code: code ?? STATUS_CODE[statusCode] ?? "internal_server_error",
        message,
      },
    }),
  };
}

/** A validation refusal already carries the envelope; forward it unchanged. */
async function validationTusError(
  response: NextResponse,
): Promise<TusProtocolError> {
  const status = response.status;
  return {
    status_code: status >= 400 && status <= 599 ? status : 500,
    body: await response.text(),
  };
}

function withTusVisitorMeta(
  meta: Record<string, string | null>,
  pending: TusPendingContext | undefined,
): Record<string, string | null> {
  if (!pending) return meta;
  if (pending.viewerId) meta["viewerId"] = pending.viewerId;
  if (pending.viewId) meta["viewId"] = pending.viewId;
  // Auth'd at create - never leave client meta able to escalate create→replace.
  meta["replaceDocumentId"] = pending.replaceDocumentId ?? null;
  meta["updateMode"] = pending.updateMode ?? null;
  return meta;
}

function createFileRequestTusServer(linkId: string, maxSizeBytes: number) {
  const tusPath = `/api/file-request/${linkId}/tus`;

  const server = createTusServer({
    path: tusPath,
    maxSize: maxSizeBytes,
    ...(locker !== undefined ? { locker } : {}),
    datastore: sharedDatastore,
    errorHandling: {
      fallbackBody: () => "Internal Server Error",
      logLabel: "File request TUS error",
    },
    onFinishError(error) {
      console.error("File request TUS finish failed:", error);
      return { status_code: 500, body: "Upload could not be completed" };
    },
    hooks: {
      async namingFunction(req, metadata) {
        const input = parseTusCreateInput(metadata);
        const filename = input.fileName;
        if (!filename) {
          throwTusError(ERRORS.INVALID_METADATA);
        }

        const validation = await validateTusCreate(req, {
          linkId,
          replaceDocumentId: input.update.replaceDocumentId,
          updateMode: input.update.updateMode,
          relativePath: input.relativePath,
          targetParentId: input.targetParentId,
          boardItemId: input.boardItemId,
          fileName: filename,
        });

        if (!validation.ok) {
          throwTusError(await validationTusError(validation.response));
        }

        const objectKey = buildS3KeyFromLink(
          {
            organizationId: validation.link.organizationId,
            organizationMetadata: validation.link.organization.metadata,
          },
          filename,
        );
        await rememberValidatedTusPending({
          objectKey,
          linkId,
          organizationId: validation.link.organizationId,
          validation,
          getBootstrap: getBootstrapCached,
        });
        return objectKey;
      },
      getFileIdFromRequest(req) {
        const encoded = tusIdFromUrl(req.url, tusPath);
        const key = encoded ? decodeTusId(encoded) : null;
        if (!key) {
          throwTusError(ERRORS.FILE_NOT_FOUND);
        }
        return key;
      },
      async onIncomingRequest(req, id) {
        if (req.method === "GET") {
          throwTusError(ERRORS.FILE_NOT_FOUND);
        }
        const pending = await getTusPending(id);
        // Fail-closed: missing pending cannot rebind to another/current link.
        if (!pending || pending.linkId !== linkId) {
          throwTusError(ERRORS.FILE_NOT_FOUND);
        }
        // Chunk ops are session-bound; see tusChunkSession for both session types.
        if (
          req.method === "PATCH" ||
          req.method === "HEAD" ||
          req.method === "DELETE"
        ) {
          await assertChunkSession(req.headers, pending, linkId);
        }
        // Sliding collect-session renewal: chunk activity extends the
        // session so slow uploads cannot expire mid-flight at finish.
        const cookie = req.headers.get("cookie") ?? "";
        const match = cookie.match(COLLECT_COOKIE_RE);
        if (match?.[1]) {
          // Proxies may quote or pad values; server-set ids are bare.
          const raw = match[1].trim().replace(/^"(.*)"$/, "$1");
          let sessionId: string;
          try {
            sessionId = decodeURIComponent(raw);
          } catch {
            sessionId = raw;
          }
          if (sessionId) {
            await touchCollectSession(sessionId, linkId).catch(() => undefined);
          }
        }
      },
      async onUploadCreate(req, upload) {
        // Same deferred-length policy as the dashboard route: reject before any
        // bytes so the plan ceiling is enforceable up front.
        if (!hasConcreteUploadLength(upload.size)) {
          throwTusError(deferredLengthTusError());
        }
        let pending = await getTusPending(upload.id);
        if (pending && pending.linkId !== linkId) {
          throwTusError(ERRORS.FILE_NOT_FOUND);
        }
        if (!pending) {
          pending = await throwFromEnsureTusPending(
            await ensureTusPending({
              req,
              linkId,
              objectKey: upload.id,
              metadata: upload.metadata,
              getBootstrap: getBootstrapCached,
            }),
          );
        }

        const meta: Record<string, string | null> = {
          ...(upload.metadata || {}),
        };
        const resolved = await resolveOrgFromObjectKey(linkId, upload.id);
        if (!resolved) {
          throwTusError(ERRORS.FILE_NOT_FOUND);
        }
        meta["organizationId"] = resolved.organizationId;
        const target = targetForPath({
          organizationId: resolved.organizationId,
          organizationMetadata:
            pending.organizationMetadata !== undefined
              ? pending.organizationMetadata
              : resolved.metadata,
          filePath: upload.id,
        });
        meta["storageTarget"] = targetMetadata(target);

        meta["linkId"] = linkId;
        return { metadata: withTusVisitorMeta(meta, pending) };
      },
      async onUploadFinish(req, upload) {
        return finishUpload(req, upload);
      },
      async afterFinish(upload, outcome) {
        if (outcome.status_code === 200) {
          await forgetTusPending(upload.id).catch(() => {});
        } else if (!isRetryableTusStatus(outcome.status_code)) {
          await forgetTusPending(upload.id).catch(() => {});
          await discardUpload(upload);
        }
      },
    },
  });

  async function discardUpload(upload: Upload): Promise<void> {
    const target = tusStorageTarget(upload);
    const owner = await resolveOrgFromObjectKey(linkId, upload.id).catch(
      () => null,
    );
    // Only this link's org's key, and only where we know it was stored.
    if (!target || !owner) return;
    const { deleteOrphanUpload } =
      await import("@/lib/storage/deleteOrphanUpload");
    await deleteOrphanUpload({
      organizationId: owner.organizationId,
      key: upload.id,
      label: "file request finish refused",
      target,
    });
  }

  async function finishUpload(
    req: NextRequest,
    upload: Upload,
  ): Promise<TusFinishOutcome> {
    const metadata = upload.metadata || {};
    const target = tusStorageTarget(upload);
    if (!target) {
      return tusFinishError(500, "Upload storage target is missing");
    }
    let pending = await getTusPending(upload.id);
    // Fail-closed: missing/mismatched pending never rebinds across links.
    if (!pending || pending.linkId !== linkId) {
      const repaired = await ensureTusPending({
        req,
        linkId,
        objectKey: upload.id,
        metadata,
        getBootstrap: getBootstrapCached,
      });
      if (!repaired.ok) {
        if (repaired.reason === "forbidden") {
          return await validationTusError(repaired.response);
        }
        return tusFinishError(404, "Upload session expired. Please try again.");
      }
      pending = repaired.pending;
    }
    const validation = await validateFileRequestUpload(req, {
      linkId,
    });
    if (!validation.ok) {
      return await validationTusError(validation.response);
    }
    const ctx = validation.context;

    try {
      const filename = fileNameFromTusMetadata(metadata);
      if (!filename) {
        return tusFinishError(400, "Filename is required");
      }

      const contentType = getTusContentType(metadata, filename);
      // Folder structure is pending-bound; finish ignores client meta.
      const relativePath =
        typeof pending.relativePath === "string" &&
        pending.relativePath.trim().length > 0
          ? pending.relativePath
          : null;
      const contentDisposition = buildAttachmentDisposition(filename);

      const objectKey = upload.id;
      if (!keyOrgMatches(ctx.link.organizationId, objectKey)) {
        console.warn(
          `File request TUS: object key rejected for link ${linkId} (invalid shape or wrong organization)`,
        );
        return tusFinishError(403, "Upload could not be completed");
      }

      const uploadBucket = tusUploadBucket(upload);
      if (!uploadBucket) {
        return tusFinishError(500, "Upload storage is unavailable");
      }

      await updateTusS3Metadata(
        ctx.link.organizationId,
        objectKey,
        uploadBucket,
        contentType,
        contentDisposition,
        target,
      );

      const size = upload.size;
      if (typeof size !== "number" || size < 0) {
        return tusFinishError(400, "Invalid upload size");
      }

      const uploadBatchId = parseUploadBatchId(metadata);
      const { replaceDocumentId, updateMode } =
        resolvePendingFileUpdate(pending);
      // Identity and target folder come from pending/session, never finish-time client meta. Containment
      // is re-checked against the current link destination — it may have moved since TUS create.
      let uploadedByViewerId: string | null;
      let viewId: string | null;
      if (replaceDocumentId) {
        const resolved = replaceSessionViewer({
          sessionViewerId: ctx.uploadedByViewerId,
          pendingViewerId: pending.viewerId,
        });
        if (!resolved.ok) {
          return tusFinishError(resolved.status, resolved.message);
        }
        uploadedByViewerId = resolved.viewerId;
        viewId = ctx.viewId ?? null;
      } else {
        uploadedByViewerId = ctx.uploadedByViewerId;
        viewId = ctx.viewId ?? null;
      }

      const boardItemId = pending.boardItemId?.trim() || null;
      const recheckLink = boardItemId
        ? {
            ...ctx.link,
            fileRequestDataRoomNodeId: pending.requestDestFolderId ?? null,
            fileRequestNodeId: null,
          }
        : ctx.link;
      const recheckedParent = await resolveViewerTargetParent(recheckLink, {
        targetParentId: parseParentNodeIdInput(pending.targetParentId ?? ""),
        isUpdate: Boolean(replaceDocumentId && updateMode),
        viewerId: uploadedByViewerId,
      });
      if ("response" in recheckedParent) {
        return await validationTusError(recheckedParent.response);
      }
      const targetParentId =
        boardItemId && !recheckedParent.value
          ? (pending.requestDestFolderId ?? null)
          : recheckedParent.value;

      const result = await finalizeFileRequestUpload(ctx, {
        fileName: filename,
        contentType,
        fileSize: size,
        objectKey,
        storageTarget: target,
        uploadedByViewerId,
        viewId,
        relativePath,
        uploadBatchId,
        replaceDocumentId,
        updateMode,
        targetParentId,
        boardItemId,
      });

      if (!result.ok) {
        console.error(
          `File request TUS finalize failed for ${objectKey}:`,
          result.message,
        );
        return tusFinishError(result.status, result.message, result.code);
      }

      await emitWebhook({
        tx: db,
        organizationId: ctx.link.organizationId,
        // Object-key seed: finalize retries re-emit; dedupe on the key.
        eventIdSeed: `file-uploaded:${objectKey}`,
        operation: { object: "file", action: "uploaded" },
        record: {
          organization_id: ctx.link.organizationId,
          file: { id: result.document.id, name: result.document.name },
          document: { id: result.document.id, name: result.document.name },
          uploader: { id: uploadedByViewerId },
          destination: {
            dataroom_id: ctx.link.dataRoomId ?? null,
            folder_id: targetParentId ?? null,
            board_item_id: boardItemId ?? null,
          },
        },
      });
      // Emit failures propagate: finalize is idempotent by object key, so
      // the retryable 500 re-emits instead of silently losing the event.

      return {
        status_code: 200,
        body: JSON.stringify({
          documentId: result.document.id,
          name: result.document.name,
        }),
      };
    } catch (error) {
      console.error("File request TUS onUploadFinish error:", error);
      // Anonymous viewer surface: never leak internal messages to the client.
      // Keep the pending context: a 500 is retryable.
      return tusFinishError(500, "Upload could not be completed");
    }
  }

  return server;
}

const FR_TUS_SERVER_CACHE_MAX = 64;

interface FrTusServerEntry {
  server: ReturnType<typeof createFileRequestTusServer>;
  maxSizeBytes: number;
}

const tusServerCache = createLruCache<FrTusServerEntry>({
  max: FR_TUS_SERVER_CACHE_MAX,
});

function getFileRequestTusServer(linkId: string, maxSizeBytes: number) {
  const hit = tusServerCache.get(linkId);
  if (hit && hit.maxSizeBytes === maxSizeBytes) return hit.server;
  const server = createFileRequestTusServer(linkId, maxSizeBytes);
  tusServerCache.set(linkId, { server, maxSizeBytes });
  return server;
}

/** Org context for the storage layer; falls back only through proof-carrying sources. */
async function resolveTusOrgContext(
  linkId: string,
  uploadId: string | null,
  pending: TusPendingContext | undefined,
  bootstrap: TusBootstrap | null,
): Promise<TusUploadOrg | undefined> {
  if (pending?.organizationId) {
    return {
      organizationId: pending.organizationId,
      organizationMetadata: pending.organizationMetadata ?? null,
    };
  }

  // Redis pending can be gone (restart, TTL): fall back to the org encoded in the object key. Leave
  // metadata unset so the store fetches the current config instead of silently using hosted default.
  const derivedOrganizationId = uploadId
    ? orgIdFromTusObjectKey(uploadId)
    : null;

  if (derivedOrganizationId && uploadId) {
    // The object key alone is not proof: only run under the derived org
    // when the cached link actually belongs to it (resolveOrgFromObjectKey
    // also returns the org metadata the store should use).
    const resolved = await resolveOrgFromObjectKey(linkId, uploadId);
    if (resolved) {
      return {
        organizationId: resolved.organizationId,
        organizationMetadata: resolved.metadata ?? null,
      };
    }
  }

  if (bootstrap?.organizationId != null) {
    return {
      organizationId: bootstrap.organizationId,
      organizationMetadata: bootstrap.organizationMetadata ?? null,
    };
  }

  return undefined;
}

export async function handleTus(
  req: NextRequest,
  params: { linkId: string },
): Promise<NextResponse> {
  // Rate-limit all methods, including the Redis-reading ones.
  const rateLimitPolicies: Record<string, { bucket: string; limit: number }> = {
    POST: { bucket: "fr-tus-create", limit: 120 },
    PATCH: { bucket: "fr-tus-patch", limit: 2_000 },
    HEAD: { bucket: "fr-tus-read", limit: 600 },
    GET: { bucket: "fr-tus-read", limit: 600 },
    DELETE: { bucket: "fr-tus-delete", limit: 60 },
    OPTIONS: { bucket: "fr-tus-read", limit: 600 },
  };
  const policy = rateLimitPolicies[req.method];
  if (policy) {
    await enforcePublicRateLimit({
      request: req,
      bucket: policy.bucket,
      limit: policy.limit,
      windowSeconds: 60,
      secondaryId: params.linkId,
    });
  }
  const uploadId = tryExtractTusUploadId(req, params.linkId);

  const pending = uploadId ? await getTusPending(uploadId) : undefined;

  const bootstrap =
    req.method === "POST" ? await getBootstrapCached(params.linkId) : null;

  const maxSizeBytes =
    pending?.maxSizeBytes ?? bootstrap?.maxSizeBytes ?? TUS_MAX_BYTES;

  const server = getFileRequestTusServer(params.linkId, maxSizeBytes);
  const organization = await resolveTusOrgContext(
    params.linkId,
    uploadId,
    pending,
    bootstrap,
  );
  const nextResponse = await handleTusWebRequest({ server, req, organization });

  // Cookie parity with the Redis touch: the browser drops cookies at
  // their fixed Max-Age even when the session was renewed server-side,
  // so chunk responses re-issue both session cookies with live expiry.
  if (req.method === "PATCH" || req.method === "POST") {
    const partitioned = isPartitionedEmbedContext(req);
    const collectSessionId = req.cookies.get(COLLECT_SESSION_COOKIE)?.value;
    if (collectSessionId) {
      const expiresAt = await touchCollectSession(
        collectSessionId,
        params.linkId,
      ).catch(() => null);
      if (expiresAt) {
        const maxAgeSeconds = Math.floor(
          (new Date(expiresAt).getTime() - Date.now()) / 1000,
        );
        if (maxAgeSeconds > 0) {
          setCollectSessionCookie(
            nextResponse,
            { sessionId: collectSessionId, expiresAt },
            { partitioned },
          );
        }
      }
    }
    const dataroomSessionId = req.cookies.get(DATAROOM_SESSION_COOKIE)?.value;
    if (dataroomSessionId) {
      const expiresAt = await touchDataroomSession(
        dataroomSessionId,
        params.linkId,
      ).catch(() => null);
      if (expiresAt) {
        const maxAgeSeconds = Math.floor(
          (new Date(expiresAt).getTime() - Date.now()) / 1000,
        );
        if (maxAgeSeconds > 0) {
          setDataroomSessionCookie(
            nextResponse,
            dataroomSessionId,
            maxAgeSeconds,
            {
              partitioned,
            },
          );
        }
      }
    }
  }

  return nextResponse;
}
