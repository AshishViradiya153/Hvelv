import {
  isJsonObject,
  type JsonObject,
  type JsonValue,
} from "@hvelv/shared/lib/jsonValue";

import { capabilitiesFor } from "./capabilities.js";
import {
  assertHttpsEndpoint,
  assertProviderEndpoint,
  isBlockedHostname,
  isBlockedIpLiteral,
  isStorageProvider,
  normalizeHostname,
  type StorageProvider,
} from "./providers.js";
import {
  CUSTOMER_STORAGE_META_KEY,
  type CustomerStorageV1,
  type ResolvedStorage,
} from "./types.js";

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

/** Same truth table as `boolFromEnv` in @hvelv/env: "true" and "1" opt in. */
function privateEndpointsAllowed(): boolean {
  const raw = process.env["ALLOW_PRIVATE_STORAGE_ENDPOINTS"];
  return raw === "true" || raw === "1";
}

type ParseOk<T> = { ok: true; value: T };
type ParseErr = { ok: false };

/** Reject key prefixes the read path would reject, so an org never silently falls back to hosted storage. */
export function isValidKeyPrefix(raw: string | null | undefined): boolean {
  return normalizeKeyPrefix(raw).ok;
}

function normalizeKeyPrefix(
  raw: unknown,
): ParseOk<string | undefined> | ParseErr {
  if (raw === undefined || raw === null) return { ok: true, value: undefined };
  if (!isNonEmptyString(raw)) return { ok: false };
  const t = raw.trim().replace(/^\/+/, "");
  if (!t) return { ok: false };
  const withSlash = t.endsWith("/") ? t : `${t}/`;
  if (
    withSlash.includes("..") ||
    withSlash.includes("\\") ||
    withSlash.includes("\0") ||
    withSlash.includes("://")
  ) {
    return { ok: false };
  }
  if (!/^[A-Za-z0-9/_-]+\/$/.test(withSlash)) return { ok: false };
  return { ok: true, value: withSlash };
}

function parseJsonObjectFromMetadata(
  organizationMetadata: string | JsonObject | null | undefined,
): JsonObject | null {
  if (organizationMetadata == null) return null;
  if (
    typeof organizationMetadata === "object" &&
    !Array.isArray(organizationMetadata)
  ) {
    return organizationMetadata;
  }
  if (typeof organizationMetadata !== "string") return null;
  try {
    const raw = JSON.parse(organizationMetadata) as JsonValue;
    return isJsonObject(raw) ? raw : null;
  } catch {
    return null;
  }
}

/** Customer-owned S3 config when present and valid; null (→ hosted storage)
 * for invalid or partial shapes. */
export function parseCustomerStorage(
  organizationMetadata: string | JsonObject | null | undefined,
): CustomerStorageV1 | null {
  const root = parseJsonObjectFromMetadata(organizationMetadata);
  if (!root) return null;
  const raw = root[CUSTOMER_STORAGE_META_KEY];
  if (raw === undefined || !isJsonObject(raw)) return null;
  if (raw["v"] !== 1) return null;

  if (
    !isNonEmptyString(raw["endpoint"]) ||
    !isNonEmptyString(raw["bucket"]) ||
    !isNonEmptyString(raw["region"])
  ) {
    return null;
  }

  const credentialId = isNonEmptyString(raw["credentialId"])
    ? String(raw["credentialId"])["trim"]()
    : undefined;

  if (!credentialId) {
    return null;
  }

  let provider: StorageProvider | undefined;

  try {
    const providerRaw = raw["provider"];
    const allowPrivate = privateEndpointsAllowed();
    provider =
      typeof providerRaw === "string" && isStorageProvider(providerRaw)
        ? providerRaw
        : undefined;

    if (provider) {
      assertProviderEndpoint({
        provider,
        endpoint: raw["endpoint"]["trim"](),
        allowPrivate,
      });
    } else if (providerRaw !== undefined) {
      return null;
    } else {
      assertHttpsEndpoint(raw["endpoint"]["trim"]());
      const host = normalizeHostname(
        new URL(raw["endpoint"]["trim"]())["hostname"],
      );
      if (
        isBlockedHostname(host) ||
        isBlockedIpLiteral(host, { allowPrivate })
      ) {
        return null;
      }
    }
  } catch {
    return null;
  }

  const keyPrefixNormalized = normalizeKeyPrefix(raw["keyPrefix"]);
  if (!keyPrefixNormalized.ok) return null;

  return {
    v: 1,
    ...(provider ? { provider } : {}),
    endpoint: raw["endpoint"]["trim"](),
    bucket: raw["bucket"]["trim"](),
    region: raw["region"]["trim"](),
    credentialId,
    forcePathStyle:
      typeof raw["forcePathStyle"] === "boolean"
        ? raw["forcePathStyle"]
        : undefined,
    keyPrefix: keyPrefixNormalized.value,
  };
}

export function hostedAwsToResolved(args: {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  hostedAwsDocumentRegion: string;
}): ResolvedStorage {
  return {
    kind: "hosted_aws",
    bucket: args.bucket,
    signingRegion: args.region,
    accessKeyId: args.accessKeyId,
    secretAccessKey: args.secretAccessKey,
    hostedAwsDocumentRegion: args.hostedAwsDocumentRegion,
    provider: "aws_s3",
  };
}

export function resolvedToFlatConfig(resolvedStorage: ResolvedStorage): {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpoint?: string;
  forcePathStyle?: boolean;
} {
  return {
    bucket: resolvedStorage.bucket,
    region: resolvedStorage.signingRegion,
    accessKeyId: resolvedStorage.accessKeyId,
    secretAccessKey: resolvedStorage.secretAccessKey,
    ...(resolvedStorage.endpoint != null
      ? { endpoint: resolvedStorage.endpoint }
      : {}),
    forcePathStyle:
      resolvedStorage.forcePathStyle ??
      capabilitiesFor(resolvedStorage.provider).alwaysPathStyle,
  };
}
