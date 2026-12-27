import "server-only";

import type { StorageTarget } from "@hvelv/object-storage";

import { normalizePrefix, orgStoragePrefix } from "@/lib/storage/keyPrefix";
import { hostedRegion } from "@/lib/storage/s3Config";
import type { JsonObject } from "@/lib/types/jsonValue";
import {
  keyOrgMatches,
  s3KeyIncludesRegionPrefix,
} from "@/lib/utils/awsRegion";
import { safeSlugPart } from "@/lib/utils/text/slug";

import { splitFilename } from "./fileName";

const UNSAFE_FRAG_RE = /%2e%2e|%2f%2f/i;

function hasControlOrBackslash(value: string): boolean {
  if (value.includes("\\")) return true;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/** One decode must not reveal separators, controls, or dot segments: `..%2f`
 *  is traversal to anything downstream that decodes the key. */
function isUnsafeAfterDecode(key: string): boolean {
  let decoded: string;
  try {
    decoded = decodeURIComponent(key);
  } catch {
    return false; // malformed escape: the key stays opaque, as S3 treats it
  }
  if (decoded === key) return false;
  if (hasControlOrBackslash(decoded)) return true;
  return decoded.split("/").some((part) => part === "." || part === "..");
}

function isSafeKeyShape(k: string): boolean {
  if (hasControlOrBackslash(k)) return false;
  if (k.includes("//")) return false;
  if (UNSAFE_FRAG_RE.test(k)) return false;
  if (isUnsafeAfterDecode(k)) return false;
  for (const part of k.split("/")) {
    if (part === "..") return false;
  }
  return true;
}

/** Reject empty, absolute, `..`, encoded/normalized traversal, `\\`, controls, and `//`. */
export function isValidS3Key(key: string): boolean {
  const k = key.trim();
  if (!k || k.startsWith("/")) return false;
  if (!isSafeKeyShape(k)) return false;

  // NFKC turns fullwidth dots/slashes into traversal; validate that form too.
  const nfkc = k.normalize("NFKC");
  return nfkc === k || isSafeKeyShape(nfkc);
}

/** Pre-fix export artifacts were written at the bucket root (`exports/...`),
 *  outside the org prefix. Only a caller holding an org-scoped DB row may opt
 *  in to reading/deleting one: the key alone proves no ownership. */
export function isLegacyExportKey(key: string): boolean {
  return key.startsWith("exports/") && isValidS3Key(key);
}

/** Fail closed on org keys; `://` URIs skip (not S3 keys). */
export function assertOrgObjectKey(
  organizationId: string,
  key: string,
  opts?: { allowLegacyExportKey?: boolean | undefined },
): void {
  if (key.includes("://")) {
    if (!keyOrgMatches(organizationId, key)) {
      throw new Error("File does not belong to this workspace");
    }
    return;
  }
  if (!isValidS3Key(key)) {
    throw new Error("Invalid file path");
  }
  if (opts?.allowLegacyExportKey === true && isLegacyExportKey(key)) {
    return;
  }
  if (!keyOrgMatches(organizationId, key)) {
    throw new Error("File does not belong to this workspace");
  }
}

export function buildOrgObjectKey(args: {
  organizationId: string;
  organizationMetadata: string | JsonObject | null | undefined;
  tail: string;
  target?: StorageTarget | undefined;
  region?: string | undefined;
}): { key: string; region: string } {
  const region =
    args.region ??
    args.target?.region ??
    hostedRegion(args.organizationMetadata);

  const connectedPrefix =
    args.target?.kind === "customer_s3_compatible"
      ? `${args.organizationId}/${normalizePrefix(
          args.target.keyPrefix ?? "hvelv/",
        )}`
      : args.target
        ? null
        : orgStoragePrefix({
            organizationId: args.organizationId,
            organizationMetadata: args.organizationMetadata,
          });

  if (connectedPrefix) {
    return { key: `${connectedPrefix}${args.tail}`, region };
  }

  const hostedTail = `${args.organizationId}/${args.tail}`;
  return {
    key: s3KeyIncludesRegionPrefix(region)
      ? `${region}/${hostedTail}`
      : hostedTail,
    region,
  };
}

/** Upload key: a random folder plus the sanitized file name. */
export function buildUploadKey(args: {
  organizationId: string;
  organizationMetadata: string | JsonObject | null | undefined;
  filename: string;
  region?: string | undefined;
  /** Required: an empty id would produce a `//` key no reader accepts. */
  nanoid: () => string;
}): { key: string; region: string } {
  const id = args.nanoid();
  const { name, ext } = splitFilename(args.filename);
  // Bound the key well under S3's 1024-byte limit even for pathological
  // API-supplied filenames; slugify can also return "" (emoji-only names),
  // which would otherwise produce a trailing-slash key.
  const slug = safeSlugPart(name, { maxLength: 180, fallback: "file" });
  // "." / ".." would make the file segment itself a traversal segment.
  const safeName = slug === "." || slug === ".." ? "file" : slug;
  // The extension is API-supplied too: keep only characters that cannot
  // introduce a path segment.
  const safeExt = ext.replace(/[^A-Za-z0-9.]/g, "").slice(0, 33);
  return buildOrgObjectKey({
    organizationId: args.organizationId,
    organizationMetadata: args.organizationMetadata,
    tail: `${id}/${safeName}${safeExt}`,
    ...(args.region ? { region: args.region } : {}),
  });
}
