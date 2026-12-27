import { S3, type S3ClientConfig } from "@aws-sdk/client-s3";

import { resolvedToFlatConfig } from "./parse-customer.js";
import type { ResolvedStorage } from "./types.js";

export function createS3Client(
  resolved: ResolvedStorage,
  options?: {
    maxAttempts?: number | undefined;
    requestHandler?: S3ClientConfig["requestHandler"] | undefined;
  },
): S3 {
  const flat = resolvedToFlatConfig(resolved);
  return new S3({
    region: flat.region,
    credentials: {
      accessKeyId: flat.accessKeyId,
      secretAccessKey: flat.secretAccessKey,
    },
    ...(flat.endpoint != null ? { endpoint: flat.endpoint } : {}),
    ...(flat.forcePathStyle != null
      ? { forcePathStyle: flat.forcePathStyle }
      : {}),
    ...(resolved.kind === "customer_s3_compatible"
      ? {
          requestChecksumCalculation: "WHEN_REQUIRED" as const,
          responseChecksumValidation: "WHEN_REQUIRED" as const,
        }
      : {}),
    ...(options?.maxAttempts != null
      ? { maxAttempts: options.maxAttempts }
      : {}),
    ...(options?.requestHandler != null
      ? { requestHandler: options.requestHandler }
      : {}),
  });
}
