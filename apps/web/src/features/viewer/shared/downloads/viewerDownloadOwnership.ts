/** Ownership is the authenticated viewer id. The delivery email is
 *  caller-typed and never proves identity. */
export function viewerDownloadIsOwner(
  row: { requestedBy: string | null },
  viewerId: string | null,
): boolean {
  return viewerId !== null && row.requestedBy === viewerId;
}
