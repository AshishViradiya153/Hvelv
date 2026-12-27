import {
  AbortMultipartUploadCommand,
  CopyObjectCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3,
} from "@aws-sdk/client-s3";
import { nanoid } from "nanoid";
import { z } from "zod";

import {
  createS3Client,
  isLocalhostDevEndpoint,
  needsEndpoint,
  type StorageProvider,
} from "@hvelv/object-storage";

import { type OrgActionContext } from "@/features/auth/server/flows/actionMiddleware";
import { decTransitCreds } from "@/lib/crypto/transitCreds.server";
import { providerSchema } from "@/lib/storage/customerMeta";
import {
  assertSafeStorageEndpoint,
  createPinnedRequestHandler,
} from "@/lib/storage/endpointSafety";
import { encodeCopySource } from "@/lib/storage/import/prefixes";
import { normalizePrefix } from "@/lib/storage/keyPrefix";
import { isAwsRegionString } from "@/lib/utils/awsRegion";

import {
  REGION_SIGNING_PROVIDERS,
  type StorageProbe,
} from "./orgStorageShared";

/** A credential is trustworthy only if it was minted for this organization. */
export function unwrapTransitCreds<
  T extends {
    accessKeyId: string;
    secretAccessKey: string;
  },
>(
  data: T,
  context: OrgActionContext,
): Promise<
  | T
  | {
      error: string;
    }
> {
  const organizationId = context.organization.id;
  if (!organizationId) {
    return Promise.resolve({
      error: "Organization not found or access denied",
    });
  }
  return decTransitCreds(
    { accessKeyId: data.accessKeyId, secretAccessKey: data.secretAccessKey },
    // Session-derived, never the client-supplied organizationId param.
    { organizationId },
  )
    .then((creds) => ({ ...data, ...creds }))
    .catch(() => ({
      // Fixed message: raw crypto errors leak algorithm/padding detail and turn
      // this into a decrypt-oracle.
      error:
        "Could not verify storage credentials. Reload the page and try again.",
    }));
}

export function awsS3EndpointFromRegion(region: string): string {
  const r = region.trim();
  // Defense in depth: never synthesize a host from a non-AWS region string, even if an edge path
  // bypasses schema validation - `s3.<region>.amazonaws.com` must stay a real AWS S3 endpoint.
  if (!isAwsRegionString(r)) {
    throw new Error(`Invalid AWS region: ${r}`);
  }
  if (r === "us-east-1") return "https://s3.amazonaws.com";
  return `https://s3.${r}.amazonaws.com`;
}

export function normalizeEndpoint(endpoint: string): string {
  return endpoint.trim().replace(/\/+$/g, "");
}

export function storageEndpoint(args: {
  provider: z.infer<typeof providerSchema>;
  endpoint: string;
  region: string;
}): string {
  const endpointRaw =
    !needsEndpoint(args.provider) && args.endpoint.trim() === ""
      ? awsS3EndpointFromRegion(args.region)
      : args.endpoint;
  return normalizeEndpoint(endpointRaw);
}

export async function makeS3Client(args: {
  provider: z.infer<typeof providerSchema>;
  endpoint: string;
  bucket: string;
  region: string;
  forcePathStyle?: boolean | undefined;
  credentials: {
    accessKeyId: string;
    secretAccessKey: string;
  };
}): Promise<S3> {
  const endpoint = storageEndpoint(args);
  // SSRF hardening: validate the endpoint (host rules + DNS resolution) and
  // pin sockets to the validated addresses before connecting.
  const pinned = await assertSafeStorageEndpoint({
    provider: args.provider,
    endpoint,
  });
  // Same factory as the runtime client: capability defaults (path-style)
  // and checksum pinning can never drift from real traffic.
  return createS3Client(
    {
      kind: "customer_s3_compatible",
      provider: args.provider,
      bucket: args.bucket,
      signingRegion: args.region,
      accessKeyId: args.credentials.accessKeyId,
      secretAccessKey: args.credentials.secretAccessKey,
      endpoint,
      ...(args.forcePathStyle != null
        ? { forcePathStyle: args.forcePathStyle }
        : {}),
    },
    {
      maxAttempts: 2,
      requestHandler: createPinnedRequestHandler(endpoint, pinned, {
        allowLoopback: isLocalhostDevEndpoint(args.provider, endpoint),
      }),
    },
  );
}
export async function probeStorage(args: {
  client: S3;
  bucket: string;
  organizationId: string;
  keyPrefix: string;
  provider?: StorageProvider | undefined;
  expectedRegion?: string | undefined;
  messages?:
    | {
        head: string;
        prefix: string;
        write: string;
        read?: string | undefined;
        copy?: string | undefined;
        multipart?: string | undefined;
      }
    | undefined;
}): Promise<StorageProbe> {
  const defaultMessages = {
    head: "We couldn't access this bucket with the provided credentials. Check bucket name, credentials, and permissions.",
    prefix:
      "Bucket access works, but we couldn't list the configured prefix. Make sure your policy allows ListObjectsV2 for the prefix.",
    write:
      "Bucket listing works, but we couldn't write under the configured prefix. Make sure your policy allows PutObject and DeleteObject on the Hvelv prefix.",
    read: "Bucket writing works, but we couldn't read back under the configured prefix. Make sure your policy allows GetObject on the Hvelv prefix.",
    copy: "Bucket read/write works, but server-side copy under the configured prefix failed. Large uploads and imports copy objects in place — make sure your policy allows GetObject + PutObject on the Hvelv prefix.",
    multipart:
      "Bucket read/write works, but multipart upload failed. Large files upload in parts — make sure your policy allows PutObject and AbortMultipartUpload on the Hvelv prefix.",
  };
  const messages = {
    head: args.messages?.head ?? defaultMessages.head,
    prefix: args.messages?.prefix ?? defaultMessages.prefix,
    write: args.messages?.write ?? defaultMessages.write,
    read: args.messages?.read ?? defaultMessages.read,
    copy: args.messages?.copy ?? defaultMessages.copy,
    multipart: args.messages?.multipart ?? defaultMessages.multipart,
  };
  let headRegion: string | undefined;
  try {
    const head = await args.client.send(
      new HeadBucketCommand({ Bucket: args.bucket }),
    );
    const metadata = head.$metadata as
      { httpHeaders?: Record<string, string> | undefined } | undefined;
    headRegion = metadata?.httpHeaders?.["x-amz-bucket-region"] ?? undefined;
  } catch {
    return {
      ok: false,
      code: "head_bucket_failed",
      message: messages.head,
    };
  }
  if (
    headRegion &&
    args.expectedRegion &&
    args.provider &&
    REGION_SIGNING_PROVIDERS.has(args.provider) &&
    headRegion !== args.expectedRegion
  ) {
    return {
      ok: false,
      code: "region_mismatch",
      message: `This bucket lives in region ${headRegion}, but you entered ${args.expectedRegion}. Sign with the bucket's region and try again.`,
    };
  }
  const prefix = `${args.organizationId}/${normalizePrefix(args.keyPrefix)}`;
  try {
    await args.client.send(
      new ListObjectsV2Command({
        Bucket: args.bucket,
        Prefix: prefix,
        MaxKeys: 1,
      }),
    );
  } catch {
    return {
      ok: false,
      code: "prefix_access_failed",
      message: messages.prefix,
    };
  }

  const probeKey = `${prefix}.hvelv-probe-${nanoid()}`;
  const copyKey = `${probeKey}-copy`;
  const mpuKey = `${probeKey}-mpu`;
  const removeQuietly = async (key: string): Promise<void> => {
    try {
      await args.client.send(
        new DeleteObjectCommand({ Bucket: args.bucket, Key: key }),
      );
    } catch {
      // A leaked empty probe object is harmless; never mask the probe result.
    }
  };
  const fail = async (
    code: string,
    message: string,
    cleanup: string[],
  ): Promise<StorageProbe> => {
    await Promise.all(cleanup.map((key) => removeQuietly(key)));
    return { ok: false, code, message };
  };
  try {
    await args.client.send(
      new PutObjectCommand({
        Bucket: args.bucket,
        Key: probeKey,
        Body: new Uint8Array(0),
        ContentType: "application/octet-stream",
      }),
    );
  } catch {
    return fail("prefix_write_failed", messages.write, []);
  }
  // Read-back: presigned delivery and processing both depend on GetObject.
  try {
    const read = await args.client.send(
      new GetObjectCommand({ Bucket: args.bucket, Key: probeKey }),
    );
    const bytes =
      typeof read.Body?.transformToByteArray === "function"
        ? await read.Body.transformToByteArray()
        : null;
    if (!read.Body || bytes == null || bytes.byteLength !== 0) {
      return fail("prefix_read_failed", messages.read, [probeKey]);
    }
  } catch {
    return fail("prefix_read_failed", messages.read, [probeKey]);
  }
  // Server-side copy: imports and >5 GiB TUS metadata updates copy in place.
  try {
    await args.client.send(
      new CopyObjectCommand({
        Bucket: args.bucket,
        Key: copyKey,
        CopySource: encodeCopySource(args.bucket, probeKey),
      }),
    );
  } catch {
    return fail("prefix_copy_failed", messages.copy, [probeKey]);
  }
  await removeQuietly(copyKey);
  // Multipart initiate/abort: large uploads depend on both.
  let multipartId: string | undefined;
  try {
    const created = await args.client.send(
      new CreateMultipartUploadCommand({
        Bucket: args.bucket,
        Key: mpuKey,
      }),
    );
    multipartId = created.UploadId ?? undefined;
    if (!multipartId)
      throw new Error("Storage did not start a multipart upload");
    await args.client.send(
      new AbortMultipartUploadCommand({
        Bucket: args.bucket,
        Key: mpuKey,
        UploadId: multipartId,
      }),
    );
  } catch {
    if (multipartId) {
      await args.client
        .send(
          new AbortMultipartUploadCommand({
            Bucket: args.bucket,
            Key: mpuKey,
            UploadId: multipartId,
          }),
        )
        .catch(() => undefined);
    }
    return fail("prefix_multipart_failed", messages.multipart, [probeKey]);
  }
  try {
    await args.client.send(
      new DeleteObjectCommand({
        Bucket: args.bucket,
        Key: probeKey,
      }),
    );
  } catch {
    await removeQuietly(probeKey);
    return fail("prefix_write_failed", messages.write, []);
  }
  return { ok: true };
}
