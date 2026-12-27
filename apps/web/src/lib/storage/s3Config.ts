import { safeDestr } from "destr";

import { env } from "@/lib/env";
import {
  isJsonObject,
  type JsonObject,
  type JsonValue,
} from "@/lib/types/jsonValue";
import {
  isAwsRegionString,
  leadingAwsRegionFromS3Key,
  S3_KEY_OMIT_REGION_PREFIX,
} from "@/lib/utils/awsRegion";

export interface S3StorageSettings {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpoint?: string | undefined;
  forcePathStyle?: boolean | undefined;
  provider?: string | undefined;
}

const HOSTED_BUCKET_ENV_PREFIX = "S3_BUCKET_NAME_";

/** "us-east-1" -> "US_EAST_1", the env var suffix. */
function regionToEnvSuffix(region: string): string {
  return region.toUpperCase().replace(/-/g, "_");
}

export function hostedRegions(): string[] {
  return [
    ...new Set(
      Object.keys(process.env)
        .filter((key) => key.startsWith(HOSTED_BUCKET_ENV_PREFIX))
        .map((key) =>
          key
            .slice(HOSTED_BUCKET_ENV_PREFIX.length)
            .toLowerCase()
            .replace(/_/g, "-"),
        ),
    ),
  ];
}

export function getS3StorageSettings(region: string): S3StorageSettings {
  return getS3StorageSettingsForRegion(region);
}

/** Settings for a region a row was written to. `fallbackBucket` (the row's
 *  persisted bucket) keeps artifacts readable after a region's env config is
 *  decommissioned: credentials are deployment-wide, the bucket is per row. */
export function getS3StorageSettingsForRegion(
  region: string,
  fallbackBucket?: string | undefined,
): S3StorageSettings {
  const envSuffix = regionToEnvSuffix(region);

  const bucketVar = `${HOSTED_BUCKET_ENV_PREFIX}${envSuffix}`;
  const regionVar = `S3_REGION_${envSuffix}`;
  const bucket = process.env[bucketVar] ?? fallbackBucket;
  const regionValue = process.env[regionVar] || region;
  const accessKeyId = env.S3_ACCESS_KEY_ID;
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY;
  if (!bucket) {
    throw new Error(`Missing environment variable: ${bucketVar}`);
  }

  if (!accessKeyId) {
    throw new Error("Missing environment variable: S3_ACCESS_KEY_ID");
  }

  if (!secretAccessKey) {
    throw new Error("Missing environment variable: S3_SECRET_ACCESS_KEY");
  }

  return {
    bucket,
    region: regionValue,
    accessKeyId,
    secretAccessKey,
  };
}

export function getOrganizationRegion(
  organizationMetadata: string | JsonObject | null | undefined,
): string | null {
  if (!organizationMetadata) {
    return null;
  }

  let metadata: JsonObject;
  if (typeof organizationMetadata === "string") {
    try {
      const raw = safeDestr<JsonValue>(organizationMetadata);
      if (!isJsonObject(raw)) return null;
      metadata = raw;
    } catch {
      return null;
    }
  } else {
    metadata = organizationMetadata;
  }

  const region = metadata["region"];
  return typeof region === "string" ? region : null;
}

export function hostedRegion(
  organizationMetadata: string | JsonObject | null | undefined,
  filePath?: string | null,
): string {
  const region =
    getOrganizationRegion(organizationMetadata) ||
    leadingAwsRegionFromS3Key(filePath);

  if (region && isAwsRegionString(region)) return region;
  return S3_KEY_OMIT_REGION_PREFIX;
}
