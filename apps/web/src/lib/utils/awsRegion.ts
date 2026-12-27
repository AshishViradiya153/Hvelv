import { defined } from "@/lib/defined";

const AWS_REGION_RE = /^[a-z]{2}-[a-z0-9-]+-\d+$/;
export const S3_KEY_OMIT_REGION_PREFIX = "ap-south-1";
export function isAwsRegionString(value: string): boolean {
  return AWS_REGION_RE.test(value.trim());
}
export function s3KeyIncludesRegionPrefix(region: string): boolean {
  return region.trim() !== S3_KEY_OMIT_REGION_PREFIX;
}
/** Keys are `organizationId/...` or `region/organizationId/...`; no other prefix is accepted. */
function keyOrgCandidates(objectKey: string): string[] {
  const parts = objectKey.split("/").filter(Boolean);
  if (parts.length < 2) return [];
  if (isAwsRegionString(defined(parts[0]))) {
    return parts.length >= 3 ? [defined(parts[1])] : [];
  }
  return [defined(parts[0])];
}
/** Best-effort org extraction for TUS keys; not a substitute for `keyOrgMatches`. */
export function orgIdFromTusObjectKey(objectKey: string): string | null {
  return keyOrgCandidates(objectKey)[0] ?? null;
}
export function keyOrgMatches(
  organizationId: string,
  objectKey: string | null | undefined,
  opts?: { allowMissing?: boolean | undefined },
): boolean {
  // Fail closed on missing keys; external-doc callers opt in explicitly.
  if (!objectKey) return opts?.allowMissing === true;
  // External URIs are never S3 keys: no scheme shortcut — callers that
  // legitimately hold external docs gate on storageType before S3 access.
  return keyOrgCandidates(objectKey).includes(organizationId);
}
export function leadingAwsRegionFromS3Key(
  filePath: string | null | undefined,
): string | null {
  if (!filePath || filePath.includes("://")) return null;
  const first = filePath.split("/").filter(Boolean)[0];
  if (!first || !isAwsRegionString(first)) return null;
  return first.trim();
}
