import "server-only";

import type { S3 } from "@aws-sdk/client-s3";
import { LRUCache } from "lru-cache";

import {
  capabilitiesFor,
  createS3Client,
  hostedAwsToResolved,
  isLocalhostDevEndpoint,
  isStorageProvider,
  resolvedToFlatConfig,
  type StorageTarget,
} from "@hvelv/object-storage";

import {
  assertPrivateS3Read,
  assertPrivateS3Write,
} from "@/features/billing/server/license";
import { ApiError } from "@/lib/api/errors";
import { getOrgMetadata } from "@/lib/api/organizationLookup";
import type { JsonObject } from "@/lib/types/jsonValue";

import {
  assertSafeStorageEndpoint,
  createPinnedRequestHandler,
} from "./endpointSafety";
import {
  getS3StorageSettingsForRegion,
  type S3StorageSettings,
} from "./s3Config";
import { getStorageCreds } from "./storageCreds";
import { resolveRoute, targetFingerprint, toTarget } from "./storageTarget";

export interface OrgS3 {
  client: S3;
  config: S3StorageSettings;
  target: StorageTarget;
}

export type S3Options = {
  maxAttempts?: number | undefined;
  orgMetadata?: string | JsonObject | null | undefined;
  target?: StorageTarget | undefined;
};

/** Read-only S3 commands; unknown commands default to writes. */
const READ_COMMANDS = new Set([
  "GetObjectCommand",
  "HeadObjectCommand",
  "GetObjectAttributesCommand",
  "GetObjectTaggingCommand",
  "ListObjectsV2Command",
  "ListObjectsCommand",
  "ListMultipartUploadsCommand",
  "ListPartsCommand",
  "HeadBucketCommand",
]);

function isReadCommand(command: unknown): boolean {
  const ctor =
    command && typeof command === "object" && "constructor" in command
      ? command.constructor
      : undefined;
  return typeof ctor === "function" && READ_COMMANDS.has(ctor.name);
}

/** Check entitlement/grace for a customer-bucket command. */
async function assertCommandAccess(
  command: unknown,
  target: StorageTarget,
  organizationId: string,
): Promise<void> {
  if (target.kind !== "customer_s3_compatible") return;
  const check = isReadCommand(command)
    ? assertPrivateS3Read
    : assertPrivateS3Write;
  await check(organizationId);
}

/** Guard every customer-bucket `.send` call. */
function guardCustomerClient(client: S3, organizationId: string): S3 {
  const send = client.send.bind(client) as unknown as (
    command: unknown,
    ...args: unknown[]
  ) => Promise<unknown>;
  client.send = (command: unknown, ...args: unknown[]) => {
    const check = isReadCommand(command)
      ? assertPrivateS3Read
      : assertPrivateS3Write;
    return Promise.resolve(check(organizationId)).then(() =>
      send(command, ...args),
    );
  };
  return client;
}

/** Presigning bypasses `.send`; call before `getSignedUrl`. */
export async function assertOrgSignedUrlAccess(
  target: StorageTarget,
  organizationId: string,
  command: unknown,
): Promise<void> {
  await assertCommandAccess(command, target, organizationId);
}

const CACHE_MAX = 500;
/** Outlive the longest transfer (ZIP build max 30 min). */
const CACHE_TTL_MS = 60 * 60 * 1000;
const clientCache = new LRUCache<string, Promise<OrgS3>>({
  max: CACHE_MAX,
  ttl: CACHE_TTL_MS,
  ttlAutopurge: true,
  updateAgeOnGet: true,
  dispose: (pending) => {
    void pending.then(
      ({ client, target }) => {
        // Customer clients share the endpoint handler's agents with other
        // clients; closing one would kill their sockets too.
        if (target.kind === "customer_s3_compatible") return;
        try {
          client.destroy();
        } catch {
          // Best-effort: the entry is unreachable after eviction.
        }
      },
      () => {
        // Rejected builds hold no client.
      },
    );
  },
});

export function clearOrgClients(organizationId: string): void {
  const prefix = `${organizationId}:`;
  for (const key of clientCache.keys()) {
    if (key.startsWith(prefix)) clientCache.delete(key);
  }
}

function cacheKey(
  organizationId: string,
  target: StorageTarget,
  maxAttempts: number | undefined,
): string {
  return `${organizationId}:${maxAttempts ?? "default"}:${targetFingerprint(target)}`;
}

export function orgS3Options(
  context: {
    organization?:
      | {
          id: string;
          metadata?: string | JsonObject | null | undefined;
        }
      | null
      | undefined;
  },
  organizationId: string,
): S3Options {
  if (!context.organization) {
    throw new ApiError({
      code: "not_found",
      message: "Organization not found",
    });
  }

  if (context.organization.id !== organizationId) {
    throw new ApiError({
      code: "forbidden",
      message: "Organization mismatch",
    });
  }

  return {
    orgMetadata: context.organization.metadata ?? null,
  };
}

function metadataToSource(
  value: string | JsonObject | null | undefined,
): string | JsonObject | null {
  if (value === undefined || value === null) return null;
  return value;
}

export async function getOrgS3(
  organizationId: string,
  filePath?: string,
  opts?: S3Options,
): Promise<OrgS3> {
  if (opts?.target) {
    return s3ForTarget(organizationId, opts.target, opts);
  }

  const useKnownMetadata = opts !== undefined && "orgMetadata" in opts;

  let metadataSource: string | JsonObject | null;

  if (useKnownMetadata) {
    metadataSource = metadataToSource(opts.orgMetadata);
  } else {
    const organization = await getOrgMetadata(organizationId);

    if (!organization) {
      throw new ApiError({
        code: "not_found",
        message: "Organization not found",
      });
    }

    metadataSource = metadataToSource(organization.metadata);
  }

  const route = resolveRoute({
    organizationId,
    organizationMetadata: metadataSource,
    filePath,
  });
  return s3ForTarget(organizationId, toTarget(route), opts);
}

async function s3ForTarget(
  organizationId: string,
  target: StorageTarget,
  opts?: Pick<S3Options, "maxAttempts">,
): Promise<OrgS3> {
  const key = cacheKey(organizationId, target, opts?.maxAttempts);
  const cached = clientCache.get(key);
  if (cached) return cached;

  const pending = buildOrgS3(organizationId, target, opts);
  clientCache.set(key, pending);
  try {
    return await pending;
  } catch (error) {
    clientCache.delete(key);
    throw error;
  }
}

async function buildOrgS3(
  organizationId: string,
  target: StorageTarget,
  opts?: Pick<S3Options, "maxAttempts">,
): Promise<OrgS3> {
  if (target.kind === "customer_s3_compatible") {
    // Credentials resolve from `credentialId` (encrypted at rest); inline
    // accessKeyId/secretAccessKey metadata is never used.
    const creds = await getStorageCreds({
      organizationId,
      credentialId: target.credentialId,
      endpoint: target.endpoint,
      bucket: target.bucket,
    });

    if (!creds) {
      throw new ApiError({
        code: "internal_server_error",
        message:
          "Connected storage credentials are missing. Reconnect storage in workspace settings.",
      });
    }

    // SSRF hardening: validate the endpoint (host rules + DNS deny-lists) and
    // pin every socket the SDK opens to the validated addresses.
    const pinned = await assertSafeStorageEndpoint({
      provider: target.provider,
      endpoint: target.endpoint,
    });
    const requestHandler = createPinnedRequestHandler(target.endpoint, pinned, {
      allowLoopback: isLocalhostDevEndpoint(target.provider, target.endpoint),
    });

    const resolved = {
      kind: "customer_s3_compatible" as const,
      provider: target.provider,
      bucket: target.bucket,
      signingRegion: target.region,
      accessKeyId: creds.accessKeyId,
      secretAccessKey: creds.secretAccessKey,
      endpoint: target.endpoint,
      ...(target.forcePathStyle != null
        ? { forcePathStyle: target.forcePathStyle }
        : {}),
      ...(target.keyPrefix != null ? { keyPrefix: target.keyPrefix } : {}),
    };
    const client = createS3Client(resolved, {
      maxAttempts: opts?.maxAttempts,
      requestHandler,
    });
    const flat = resolvedToFlatConfig(resolved);
    const config: S3StorageSettings = {
      bucket: flat.bucket,
      region: flat.region,
      accessKeyId: flat.accessKeyId,
      secretAccessKey: flat.secretAccessKey,
      provider: target.provider,
      ...(flat.endpoint != null ? { endpoint: flat.endpoint } : {}),
      ...(flat.forcePathStyle != null
        ? { forcePathStyle: flat.forcePathStyle }
        : {}),
    };

    return {
      client: guardCustomerClient(client, organizationId),
      config,
      target,
    };
  }

  // The row persists the bucket and region its bytes landed in: resolve by
  // those, so a decommissioned region's env entry cannot make it unreadable.
  const envConfig = getS3StorageSettingsForRegion(target.region, target.bucket);
  const resolved = hostedAwsToResolved({
    bucket: target.bucket,
    region: envConfig.region,
    accessKeyId: envConfig.accessKeyId,
    secretAccessKey: envConfig.secretAccessKey,
    hostedAwsDocumentRegion: target.region,
  });

  const client = createS3Client(resolved, {
    maxAttempts: opts?.maxAttempts,
  });

  return {
    client,
    config: { ...envConfig, bucket: target.bucket, provider: "aws_s3" },
    target,
  };
}

const SSE = "aws:kms" as const;

export function withSse<T extends object>(
  params: T,
  config?: Pick<S3StorageSettings, "provider" | "endpoint"> | null,
): T & { ServerSideEncryption?: typeof SSE } {
  // Customer buckets: bucket-default encryption governs. Forcing aws:kms
  // per-object would require KMS grants (GenerateDataKey/Decrypt) that the
  // connect probe and recommended IAM policy deliberately do not demand.
  if (config?.endpoint) return params;
  const provider = config?.provider;
  if (
    provider && isStorageProvider(provider)
      ? capabilitiesFor(provider).supportsSseKms
      : !provider
  ) {
    return { ...params, ServerSideEncryption: SSE };
  }
  return params;
}
