/** Explicit choice wins; otherwise the room's own mirror policy, else mirror. */
export function resolveLibraryVisible(
  override?: boolean,
  roomOnlyUploads?: boolean,
): boolean {
  if (override !== undefined) return override;
  if (roomOnlyUploads !== undefined) return !roomOnlyUploads;
  return true;
}
