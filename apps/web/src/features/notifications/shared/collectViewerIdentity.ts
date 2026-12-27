/** Who a collect notification may attribute. An unverified email is a claim,
 *  not an identity: it is neither displayed as the viewer's email nor used to
 *  resolve a user or suppress that user's notifications. */
export function collectViewerIdentity(input: {
  verified: boolean;
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
}): { email: string | null; label: string | null } {
  const email = input.verified
    ? input.viewerEmail?.trim().toLowerCase() || null
    : null;
  const name = input.viewerName?.trim() || null;
  return { email, label: name || email };
}
