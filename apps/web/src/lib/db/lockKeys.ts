/** One lock per organization + storage key, used by upload finalization. */
export function documentKeyLockKey(
  organizationId: string,
  key: string,
): string {
  return `doc:key:${organizationId}:${key}`;
}

/** Serializes primary-version changes for one document. */
export function documentVersionLockKey(
  organizationId: string,
  documentId: string,
): string {
  return `doc:versions:${organizationId}:${documentId}`;
}
