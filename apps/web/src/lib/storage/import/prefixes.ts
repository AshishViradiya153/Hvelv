import { defined } from "@/lib/defined";
import { normalizePrefix } from "@/lib/storage/keyPrefix";

const SCAN_PREFIX_RE = /^[A-Za-z0-9._/-]+\/$/;
/** Scan prefixes normalize exactly like write prefixes (see keyPrefix.ts). */
export const normalizeScanPrefix = normalizePrefix;
export function isValidScanPrefix(raw: string): boolean {
  const normalized = normalizeScanPrefix(raw);
  if (normalized === "") return true;
  if (
    normalized.includes("..") ||
    normalized.includes("\\") ||
    normalized.includes("\0") ||
    normalized.includes("://")
  ) {
    return false;
  }
  return SCAN_PREFIX_RE.test(normalized);
}
export function isKeyUnderPrefix(key: string, prefix: string): boolean {
  if (prefix === "") return true;
  const normalized = prefix.endsWith("/") ? prefix : `${prefix}/`;
  return key.startsWith(normalized);
}
export function isKeyUnderAnyPrefix(key: string, prefixes: string[]): boolean {
  return prefixes.some((prefix) => isKeyUnderPrefix(key, prefix));
}
export function folderNameFromPrefix(prefix: string): string {
  const trimmed = prefix.replace(/\/+$/, "");
  const parts = trimmed.split("/").filter(Boolean);
  return parts.at(-1) ?? trimmed;
}
export function fileNameFromKey(key: string): string {
  const parts = key.split("/").filter(Boolean);
  return parts.at(-1) ?? key;
}
function pathSegments(prefix: string): string[] {
  return prefix.replace(/\/+$/, "").split("/").filter(Boolean);
}
export function uniqueImportRootLabels(
  prefixes: string[],
): Map<string, string> {
  const normalized = Array.from(
    new Set(
      prefixes
        .map((prefix) => normalizeScanPrefix(prefix))
        .filter((prefix) => prefix !== ""),
    ),
  );
  const partsList = normalized.map((prefix) => pathSegments(prefix));
  const maxTake = partsList.reduce(
    (max, parts) => Math.max(max, parts.length),
    0,
  );
  const labelsForTake = (take: number): string[] =>
    partsList.map((parts) => {
      if (parts.length === 0) return "";
      const used = Math.min(take, parts.length);
      return parts.slice(-used).join("/");
    });
  let take = 1;
  let labels = labelsForTake(take);
  while (take < maxTake && new Set(labels).size !== labels.length) {
    take += 1;
    labels = labelsForTake(take);
  }
  // Absolute fallback if labels still collide after widening (shouldn't happen).
  if (new Set(labels).size !== labels.length) {
    labels = partsList.map((parts) => parts.join("/"));
  }
  const result = new Map<string, string>();
  for (let i = 0; i < normalized.length; i++) {
    const prefix = defined(normalized[i]);
    const label = defined(labels[i]);
    if (label) result.set(prefix, label);
  }
  return result;
}
function folderPathFromKey(key: string, rootPrefix: string): string | null {
  const normalizedRoot =
    rootPrefix === ""
      ? ""
      : rootPrefix.endsWith("/")
        ? rootPrefix
        : `${rootPrefix}/`;
  if (!isKeyUnderPrefix(key, normalizedRoot)) return null;
  const relative = normalizedRoot ? key.slice(normalizedRoot.length) : key;
  if (!relative || relative.endsWith("/")) return null;
  const lastSlash = relative.lastIndexOf("/");
  if (lastSlash <= 0) return null;
  const path = relative.slice(0, lastSlash).replace(/\/+$/, "");
  return path.length > 0 ? path : null;
}
/** The longest selected prefix owning `key`, or null when none does. */
export function matchingPrefix(
  key: string,
  prefixes: readonly string[],
): string | null {
  let match: string | null = null;
  for (const prefix of prefixes) {
    if (
      isKeyUnderPrefix(key, prefix) &&
      (!match || prefix.length > match.length)
    ) {
      match = prefix;
    }
  }
  return match;
}

export function folderPathForImportKey(
  key: string,
  items: Array<{
    type: "prefix" | "object";
    key: string;
  }>,
  rootLabels?: Map<string, string>,
): string | null {
  const compact = rootLabels ? items : compactSelection(items);
  const prefixItems = compact
    .filter((item) => item.type === "prefix")
    .map((item) => (rootLabels ? item.key : normalizeScanPrefix(item.key)));
  const root = matchingPrefix(key, prefixItems);
  if (root !== null) {
    if (root === "") return folderPathFromKey(key, "");
    const roots = rootLabels ?? uniqueImportRootLabels(prefixItems);
    const selectedRoot = roots.get(root) ?? folderNameFromPrefix(root);
    const nested = folderPathFromKey(key, root);
    if (!selectedRoot) return nested;
    return nested ? `${selectedRoot}/${nested}` : selectedRoot;
  }
  if (compact.some((item) => item.type === "object" && item.key === key)) {
    return null;
  }
  return folderPathFromKey(key, "");
}
export function compactSelection<
  T extends {
    type: "prefix" | "object";
    key: string;
  },
>(items: T[]): T[] {
  const normalized = items.map((item) =>
    item.type === "prefix"
      ? { ...item, key: normalizeScanPrefix(item.key) }
      : item,
  );
  const prefixes = normalized
    .flatMap((item) => (item.type === "prefix" ? [item.key] : []))
    .sort((a, b) => a.length - b.length);
  const keptPrefixes: string[] = [];
  for (const prefix of prefixes) {
    if (keptPrefixes.some((parent) => isKeyUnderPrefix(prefix, parent))) {
      continue;
    }
    keptPrefixes.push(prefix);
  }
  const prefixSet = new Set(keptPrefixes);
  return normalized.filter((item) => {
    if (item.type === "prefix") return prefixSet.has(item.key);
    return !keptPrefixes.some((prefix) => isKeyUnderPrefix(item.key, prefix));
  });
}
export function encodeCopySource(bucket: string, key: string): string {
  return `${bucket}/${encodeURIComponent(key).replace(/%2F/g, "/")}`;
}
export function requireWholeBucketAck(
  scanPrefixes: string[],
  acknowledgeWholeBucket?: boolean,
): string | null {
  if (scanPrefixes.includes("") && !acknowledgeWholeBucket) {
    return "Confirm whole-bucket scan before enabling.";
  }
  return null;
}
