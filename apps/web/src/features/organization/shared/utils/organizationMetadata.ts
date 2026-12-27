import { safeDestr } from "destr";

import {
  isJsonObject,
  type JsonObject,
  type JsonValue,
} from "@/lib/types/jsonValue";

export function parseOrgMetadata(raw: string | null | undefined): JsonObject {
  if (!raw) return {};
  try {
    const v = safeDestr<JsonValue>(raw);
    return isJsonObject(v) ? v : {};
  } catch {
    return {};
  }
}

export function stringifyOrgMetadata(metadata: JsonObject): string {
  return JSON.stringify(metadata);
}

/** Never leave the server: storage config keeps only `credentialId` + `accessKeyIdLast4`. */
const METADATA_SECRET_KEYS = new Set([
  "accessKeyId",
  "secretAccessKey",
  "accessKeySecret",
  "secretKey",
  "clientSecret",
  "privateKey",
]);

function redactSecrets(value: JsonValue): JsonValue {
  if (Array.isArray(value)) {
    return value.map(redactSecrets);
  }
  if (!isJsonObject(value)) return value;

  const out: JsonObject = {};
  for (const [key, entryValue] of Object.entries(value)) {
    // Storage destination config (endpoint/bucket/credential hints) is
    // developers:storage-only targeting data; clients load it through the
    // permission-gated storage actions, never from org metadata.
    if (key === "customerObjectStorage") continue;
    if (METADATA_SECRET_KEYS.has(key)) {
      out[key] = "[REDACTED]";
      continue;
    }
    out[key] = redactSecrets(entryValue);
  }
  return out;
}

/** Secret keys are redacted, so the result is safe for any member (RSC/cache). */
function sanitizeClientMetadata(raw: string | null | undefined): JsonObject {
  const parsed = parseOrgMetadata(raw);
  return redactSecrets(parsed) as JsonObject;
}

/** String form of {@link sanitizeClientMetadata} for JSON-string `metadata` fields. */
export function sanitizeOrgMetadata(
  raw: string | null | undefined,
): string | null | undefined {
  if (raw == null) return raw;
  const sanitized = sanitizeClientMetadata(raw);
  return stringifyOrgMetadata(sanitized);
}
