import { z } from "zod";

import { type StorageProvider } from "@hvelv/object-storage";
import { organizationIdSchema } from "@hvelv/shared/lib/ids";

import { providerSchema } from "@/lib/storage/customerMeta";

import {
  validateAwsS3Region,
  validateBucketName,
  validateKeyPrefix,
  validateStorageEndpoint,
} from "./orgStorageValidate";

export const connectSchema = z
  .object({
    organizationId: organizationIdSchema,
    provider: providerSchema,
    endpoint: z
      .string()
      .optional()
      .transform((v) => (v ?? "").trim()),
    bucket: z.string().min(1, "Bucket is required").max(255),
    region: z.string().min(1, "Region is required").max(64),
    keyPrefix: z
      .string()
      .min(1, "Prefix is required")
      .max(128)
      .transform((v) => v.trim()),
    forcePathStyle: z.boolean().optional(),
    accessKeyId: z
      .string()
      .max(4096)
      .optional()
      .transform((v) => (v ?? "").trim()),
    secretAccessKey: z
      .string()
      .max(4096)
      .optional()
      .transform((v) => (v ?? "").trim()),
  })
  .superRefine((v, ctx) => {
    validateStorageEndpoint({
      provider: v.provider,
      endpoint: v.endpoint,
      ctx,
    });
    validateAwsS3Region({
      provider: v.provider,
      region: v.region,
      ctx,
    });
    validateKeyPrefix(v.keyPrefix, ctx);
    validateBucketName(v.bucket, ctx);
  });

export const disconnectSchema = z.object({
  organizationId: organizationIdSchema,
});

export const testSchema = z
  .object({
    organizationId: organizationIdSchema,
    provider: providerSchema,
    endpoint: z
      .string()
      .optional()
      .transform((v) => (v ?? "").trim()),
    bucket: z.string().min(1, "Bucket is required").max(255),
    region: z.string().min(1, "Region is required").max(64),
    keyPrefix: z
      .string()
      .min(1, "Prefix is required")
      .max(128)
      .transform((v) => v.trim()),
    forcePathStyle: z.boolean().optional(),
    accessKeyId: z.string().min(1, "Access key is required").max(4096),
    secretAccessKey: z.string().min(1, "Secret key is required").max(4096),
  })
  .superRefine((v, ctx) => {
    validateStorageEndpoint({
      provider: v.provider,
      endpoint: v.endpoint,
      ctx,
    });
    validateAwsS3Region({
      provider: v.provider,
      region: v.region,
      ctx,
    });
    validateKeyPrefix(v.keyPrefix, ctx);
    validateBucketName(v.bucket, ctx);
  });
export type StorageProbe =
  | {
      ok: true;
    }
  | {
      ok: false;
      code: string;
      message: string;
    };

/** Providers whose signing region must equal the bucket's home region. */
export const REGION_SIGNING_PROVIDERS: ReadonlySet<StorageProvider> = new Set([
  "aws_s3",
  "wasabi",
  "backblaze",
  "scaleway",
]);
