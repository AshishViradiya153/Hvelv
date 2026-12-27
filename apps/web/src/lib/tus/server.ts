import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { Server, type Upload } from "@tus/server";
import type { DataStore, Locker } from "@tus/utils";

import type { StorageTarget } from "@hvelv/object-storage";

import {
  getAppOrigin,
  isBuildPhase,
  isProduction,
  isVercel,
} from "@/lib/env/envAccessors";
import { redis } from "@/lib/redis";
import { RedisLocker } from "@/lib/redisLocker";
import { MultiRegionS3Store } from "@/lib/storage/regionStore";
import { targetFromMetadata } from "@/lib/storage/storageTarget";
import {
  runWithTusUploadOrg,
  type TusUploadOrg,
} from "@/lib/storage/tusContext";
import { encodeTusId } from "@/lib/storage/tusKey";
import type { TusBucketOverride } from "@/lib/storage/tusMeta";

/** Uploads are same-origin; never reflect arbitrary cross-origin callers. */
const APP_ORIGIN = getAppOrigin();

/** What a finish hook may hand back to tus (both fields are optional). */
export type TusFinishOutcome = { status_code?: number; body?: string };

/** What an error hook must hand back to tus. */
export type TusErrorOutcome = { status_code: number; body: string };

type TusErrorLike = { status_code?: unknown; body?: unknown };

/** Next may proxy or duplicate NextRequest across bundles, so check the shape, not `instanceof`. */
function nextRequest(req: Request): NextRequest {
  if (req instanceof NextRequest || ("nextUrl" in req && "cookies" in req)) {
    return req as NextRequest;
  }
  throw new Error("tus hook received a request not passed by handleWeb");
}

/** Normalize an arbitrary tus error into the `{ status_code, body }` contract. */
function normalizeTusError(
  err: unknown,
  options: { fallbackBody: (status: number) => string; logLabel: string },
): TusErrorOutcome {
  const e = err as TusErrorLike;
  const raw = e.status_code;
  const status =
    typeof raw === "number" && Number.isInteger(raw) && raw >= 400 && raw <= 599
      ? raw
      : 500;
  const body =
    typeof e.body === "string" && e.body.trim().length > 0
      ? e.body.trim()
      : options.fallbackBody(status);
  if (raw !== status) {
    // Unknown failure mode: log it. A rejected user action is not an incident.
    console.error(`${options.logLabel}:`, err);
  }
  return { status_code: status, body };
}

/** 5xx/408/429 are retryable: keep the object so the client retry can finalize it. */
export function isRetryableTusStatus(status: number | undefined): boolean {
  return (
    status === undefined || status === 408 || status === 429 || status >= 500
  );
}

/** Storage target stamped into the upload metadata at create time. */
export function tusStorageTarget(upload: Upload): StorageTarget | undefined {
  return targetFromMetadata(upload.metadata || {});
}

/** Bucket the bytes actually landed in, as reported by the store. */
export function tusUploadBucket(upload: Upload): string | undefined {
  return (upload.storage as TusBucketOverride).bucket;
}

/** One Redis locker per surface: required in production (builds excepted), optional otherwise. */
export function createTusLocker(options: {
  /** Completes "Redis is required for ... in production". */
  label: string;
  acquireLockTimeout?: number | undefined;
  warnWhenUnconfigured?: boolean | undefined;
}): Locker | undefined {
  if (!redis && isProduction() && !isBuildPhase()) {
    throw new Error(
      `Redis is required for ${options.label} in production. ` +
        "Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.",
    );
  }
  if (!redis && options.warnWhenUnconfigured) {
    console.warn(
      "[tus] Redis not configured: pending uploads are memory-only and strand across instances. " +
        "Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.",
    );
  }
  return redis
    ? new RedisLocker({
        redisClient: redis,
        ...(options.acquireLockTimeout !== undefined
          ? { acquireLockTimeout: options.acquireLockTimeout }
          : {}),
      })
    : undefined;
}

export type TusServerHooks = {
  /** Maps the request URL to the upload's S3 object key. */
  getFileIdFromRequest(req: NextRequest): string;
  /** Object-key naming at create time. */
  namingFunction(
    req: NextRequest,
    metadata: Record<string, string | null> | undefined,
  ): string | Promise<string>;
  /** Runs for every request before tus handles it (chunk binding, renewal). */
  onIncomingRequest?:
    ((req: NextRequest, uploadId: string) => Promise<void>) | undefined;
  onUploadCreate?:
    | ((
        req: NextRequest,
        upload: Upload,
      ) => Promise<{ metadata?: Upload["metadata"] }>)
    | undefined;
  /** Finish body; the outcome/cleanup pipeline around it lives in the factory. */
  onUploadFinish?:
    | ((req: NextRequest, upload: Upload) => Promise<TusFinishOutcome>)
    | undefined;
  /** Runs after the finish body produced an outcome (pending/object cleanup). */
  afterFinish?:
    ((upload: Upload, outcome: TusFinishOutcome) => Promise<void>) | undefined;
  /** Overrides the default `${proto}://${host}${path}/${encodedId}` builder. */
  generateUrl?:
    | ((
        req: NextRequest,
        options: { proto: string; host: string; path: string; id: string },
      ) => string)
    | undefined;
  /** Overrides the default `normalizeTusError` mapping. */
  onResponseError?:
    ((req: NextRequest, err: unknown) => TusErrorOutcome) | undefined;
};

export type TusServerOptions = {
  path: string;
  /** Fixed byte ceiling, or a callback read at request time. */
  maxSize: number | (() => number | Promise<number>);
  locker?: Locker | undefined;
  datastore?: DataStore | undefined;
  hooks: TusServerHooks;
  /** Fallbacks used by the default error normalizer. */
  errorHandling?: {
    fallbackBody: (status: number) => string;
    logLabel: string;
  };
  /** Maps an unexpected finish-body failure to an outcome; without it the error propagates. */
  onFinishError?: (error: unknown) => TusFinishOutcome;
};

const DEFAULT_GENERATE_URL = (
  _req: unknown,
  {
    proto,
    host,
    path,
    id,
  }: { proto: string; host: string; path: string; id: string },
) => `${proto}://${host}${path}/${encodeTusId(id)}`;

const DEFAULT_ERROR_HANDLING = {
  fallbackBody: () => "Internal Server Error",
  logLabel: "TUS error",
};

async function runTusFinish(options: {
  upload: Upload;
  finish: () => Promise<TusFinishOutcome>;
  onFinishError?: ((error: unknown) => TusFinishOutcome) | undefined;
  afterFinish?:
    ((upload: Upload, outcome: TusFinishOutcome) => Promise<void>) | undefined;
}): Promise<TusFinishOutcome> {
  let outcome: TusFinishOutcome;
  try {
    outcome = await options.finish();
  } catch (error) {
    if (!options.onFinishError) throw error;
    outcome = options.onFinishError(error);
  }
  await options.afterFinish?.(options.upload, outcome);
  return outcome;
}

/** Builds the tus server shared by both surfaces; all policy lives in hooks. */
export function createTusServer(options: TusServerOptions): Server {
  const { hooks } = options;
  const errorHandling = options.errorHandling ?? DEFAULT_ERROR_HANDLING;
  const {
    afterFinish,
    generateUrl,
    onIncomingRequest,
    onResponseError,
    onUploadCreate,
    onUploadFinish,
  } = hooks;

  return new Server({
    path: options.path,
    // A finished upload is the live storage object: never DELETE-deletable.
    disableTerminationForFinishedUploads: true,
    allowedOrigins: [APP_ORIGIN],
    maxSize: options.maxSize,
    ...(options.locker !== undefined ? { locker: options.locker } : {}),
    respectForwardedHeaders: isVercel(),
    datastore: options.datastore ?? new MultiRegionS3Store(),
    generateUrl: generateUrl
      ? (req, urlOptions) => generateUrl(nextRequest(req), urlOptions)
      : DEFAULT_GENERATE_URL,
    getFileIdFromRequest: (req) => hooks.getFileIdFromRequest(nextRequest(req)),
    namingFunction: (req, metadata) =>
      hooks.namingFunction(nextRequest(req), metadata),
    ...(onIncomingRequest
      ? {
          onIncomingRequest: (req: Request, uploadId: string) =>
            onIncomingRequest(nextRequest(req), uploadId),
        }
      : {}),
    ...(onUploadCreate
      ? {
          onUploadCreate: (req: Request, upload: Upload) =>
            onUploadCreate(nextRequest(req), upload),
        }
      : {}),
    onUploadFinish: (req: Request, upload: Upload) =>
      runTusFinish({
        upload,
        finish: () =>
          onUploadFinish
            ? onUploadFinish(nextRequest(req), upload)
            : Promise.resolve({}),
        onFinishError: options.onFinishError,
        afterFinish,
      }),
    onResponseError: (req, err) =>
      onResponseError
        ? onResponseError(nextRequest(req), err)
        : normalizeTusError(err, errorHandling),
  });
}

/** Runs one tus request under the org context, returning a NextResponse. */
export async function handleTusWebRequest(options: {
  server: Server;
  req: NextRequest;
  organization?: TusUploadOrg | undefined;
}): Promise<NextResponse> {
  const run = () => options.server.handleWeb(options.req);
  const response =
    options.organization !== undefined
      ? await runWithTusUploadOrg(options.organization, run)
      : await run();

  return new NextResponse(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}
