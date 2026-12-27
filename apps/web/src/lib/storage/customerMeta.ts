/* @license Enterprise */

import { z } from "zod";

import {
  defaultPathStyle,
  defaultRegion,
  parseCustomerStorage,
  STORAGE_PROVIDERS,
  type CustomerStorageV1,
  type StorageProvider,
} from "@hvelv/object-storage/shared";

import { isJsonObject, type JsonObject } from "@/lib/types/jsonValue";

export const providerSchema = z.enum(STORAGE_PROVIDERS);

export type StorageMeta = CustomerStorageV1 & {
  accessKeyIdLast4?: string | undefined;
  /** Last background health-probe outcome (see storageHealthSweep). */
  health?: StorageHealth | undefined;
};

export type StorageHealth = {
  status: "ok" | "failed";
  /** ISO timestamp of the probe that produced this status. */
  checkedAt: string;
  error?: string | undefined;
};

export function parseStorageHealth(metadata: JsonObject): StorageHealth | null {
  const raw = metadata["storageHealth"];
  if (raw === undefined || !isJsonObject(raw)) return null;
  if (raw["status"] !== "ok" && raw["status"] !== "failed") return null;
  if (typeof raw["checkedAt"] !== "string" || !raw["checkedAt"]) return null;
  return {
    status: raw["status"],
    checkedAt: raw["checkedAt"],
    ...(typeof raw["error"] === "string" && raw["error"]
      ? { error: raw["error"] }
      : {}),
  };
}

export function parseStorage(metadata: JsonObject): StorageMeta | null {
  const parsed = parseCustomerStorage(metadata);
  if (!parsed) return null;

  const raw = metadata["customerObjectStorage"];
  const accessKeyIdLast4 =
    raw !== undefined &&
    isJsonObject(raw) &&
    typeof raw["accessKeyIdLast4"] === "string"
      ? raw["accessKeyIdLast4"]
      : undefined;
  const health = parseStorageHealth(metadata) ?? undefined;

  return {
    ...parsed,
    ...(accessKeyIdLast4 ? { accessKeyIdLast4 } : {}),
    ...(health ? { health } : {}),
  };
}

export type StorageValues = {
  provider: StorageProvider;
  endpoint: string;
  bucket: string;
  region: string;
  keyPrefix: string;
  forcePathStyle: boolean;
  accessKeyId: string;
  secretAccessKey: string;
};

export function formDefaults(existing: StorageMeta | null): StorageValues {
  const provider = existing?.provider ?? "aws_s3";
  return {
    provider,
    endpoint: existing?.endpoint ?? "",
    bucket: existing?.bucket ?? "",
    region: existing?.region ?? defaultRegion(provider),
    keyPrefix: existing?.keyPrefix ?? "hvelv/",
    forcePathStyle: existing?.forcePathStyle ?? defaultPathStyle(provider),
    accessKeyId: "",
    secretAccessKey: "",
  };
}
