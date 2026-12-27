import "server-only";

import { DeleteObjectCommand, PutObjectCommand, S3 } from "@aws-sdk/client-s3";
import { createRandomStringGenerator } from "@better-auth/utils/random";

import { assertProviderEndpoint } from "@hvelv/object-storage";

import { env } from "@/lib/env";

import { buildHostedImageUrl } from "./hostedImageUrl";

interface R2ImageSettings {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

let cachedClient: S3 | null = null;
let cachedClientEndpoint: string | null = null;

/** Optional in schema, so validated lazily and thrown on first use. */
function required(value: string | undefined, name: string): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return trimmed;
}

function getR2ImageSettings(): R2ImageSettings {
  const endpoint = required(env.R2_ENDPOINT, "R2_ENDPOINT");
  assertProviderEndpoint({ provider: "cloudflare_r2", endpoint });

  return {
    endpoint,
    bucket: required(env.R2_IMAGE_BUCKET, "R2_IMAGE_BUCKET"),
    accessKeyId: required(env.R2_ACCESS_KEY_ID, "R2_ACCESS_KEY_ID"),
    secretAccessKey: required(env.R2_SECRET_ACCESS_KEY, "R2_SECRET_ACCESS_KEY"),
  };
}

function getR2ImageClient(): S3 {
  const config = getR2ImageSettings();
  if (cachedClient && cachedClientEndpoint === config.endpoint) {
    return cachedClient;
  }

  cachedClient = new S3({
    region: "auto",
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  cachedClientEndpoint = config.endpoint;
  return cachedClient;
}

const IMAGE_CACHE_CONTROL = "public, max-age=31536000, immutable";
const generateSuffix = createRandomStringGenerator("a-z", "0-9");

export interface BuildImageKeyInput {
  organizationId: string;
  imageType: string;
  imageSubtype: string;
  identifier?: string | undefined;
  filename: string;
}

/** `{organizationId}/{type}/{subtype}/{id}-{ts}-{suffix}-{filename}`. */
export function buildImageKey(input: BuildImageKeyInput): string {
  const timestamp = Date.now();
  const randomSuffix = generateSuffix(6);
  const prefix = `${input.organizationId}/${input.imageType}/${input.imageSubtype}`;
  return input.identifier
    ? `${prefix}/${input.identifier}-${timestamp}-${randomSuffix}-${input.filename}`
    : `${prefix}/${timestamp}-${randomSuffix}-${input.filename}`;
}

export interface PutR2ImageInput {
  key: string;
  body: Uint8Array | Buffer | string;
  contentType: string;
}

/** Returns `{NEXT_PUBLIC_R2_IMAGE_PUBLIC_BASE_URL}/{key}`. */
export async function putR2Image(input: PutR2ImageInput): Promise<string> {
  const config = getR2ImageSettings();
  const key = input.key.replace(/^\/+/, "");
  if (
    !key ||
    key.endsWith("/") ||
    key.split("/").includes("..") ||
    // eslint-disable-next-line no-control-regex -- detection is the point: reject keys carrying control chars
    /[\u0000-\u001f\u007f\\]/.test(key)
  ) {
    throw new Error(`Invalid R2 image key: "${input.key}"`);
  }

  await getR2ImageClient().send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: input.body,
      ContentType: input.contentType,
      CacheControl: IMAGE_CACHE_CONTROL,
    }),
  );

  return buildHostedImageUrl(key);
}

export async function deleteR2Image(key: string): Promise<void> {
  const config = getR2ImageSettings();
  const normalized = key.replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.endsWith("/") ||
    normalized.split("/").includes("..")
  ) {
    throw new Error(`Invalid R2 image key: "${key}"`);
  }
  await getR2ImageClient().send(
    new DeleteObjectCommand({
      Bucket: config.bucket,
      Key: normalized,
    }),
  );
}
