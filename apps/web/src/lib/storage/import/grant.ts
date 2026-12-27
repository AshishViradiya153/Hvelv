import { parseOrgMetadata } from "@/features/organization/shared/utils/organizationMetadata";
import { isJsonObject, type JsonObject } from "@/lib/types/jsonValue";

import { isValidScanPrefix, normalizeScanPrefix } from "./prefixes";
import { STORAGE_IMPORT_META_KEY, type CustomerStorageImportV1 } from "./types";

export function parseImportGrant(
  metadata: string | JsonObject | null | undefined,
): CustomerStorageImportV1 | null {
  const parsed =
    typeof metadata === "string" || metadata == null
      ? parseOrgMetadata(metadata)
      : metadata;
  const raw = parsed[STORAGE_IMPORT_META_KEY];
  if (raw === undefined || !isJsonObject(raw)) return null;
  if (raw["v"] !== 1 || raw["enabled"] !== true) return null;
  if (!Array.isArray(raw["scanPrefixes"])) return null;

  const scanPrefixes: string[] = [];
  for (const item of raw["scanPrefixes"]) {
    if (typeof item !== "string") return null;
    if (!isValidScanPrefix(item)) return null;
    scanPrefixes.push(normalizeScanPrefix(item));
  }
  if (scanPrefixes.length === 0) return null;

  const consentedAt =
    typeof raw["consentedAt"] === "string" ? raw["consentedAt"] : null;
  const consentedByUserId =
    typeof raw["consentedByUserId"] === "string"
      ? raw["consentedByUserId"]
      : null;
  if (!consentedAt || !consentedByUserId) return null;

  return {
    v: 1,
    enabled: true,
    scanPrefixes,
    consentedAt,
    consentedByUserId,
  };
}

export function serializeImportGrant(
  grant: CustomerStorageImportV1,
): JsonObject {
  return {
    v: 1,
    enabled: true,
    scanPrefixes: grant.scanPrefixes,
    consentedAt: grant.consentedAt,
    consentedByUserId: grant.consentedByUserId,
  };
}
