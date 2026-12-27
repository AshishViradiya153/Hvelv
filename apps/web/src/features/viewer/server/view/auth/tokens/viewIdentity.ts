import "server-only";

import { canonicalEmail } from "@hvelv/shared/lib/recipientEmails";

export type OpenViewIdentitySnapshot = {
  viewerId: string | null;
  viewerEmail: string | null;
  viewerName: string | null;
};

export function normalizeViewerEmail(
  email: string | null | undefined,
): string | null {
  if (typeof email !== "string") return null;
  const canonical = canonicalEmail(email);
  return canonical || null;
}

export function viewRequiresViewerName(input: {
  isAgreementDocument?: boolean | null | undefined;
  enableAgreement?: boolean | null | undefined;
}): boolean {
  return Boolean(input.enableAgreement);
}

export function missingAgreementViewerName(
  name: string | null | undefined,
): boolean {
  return !name?.trim();
}

export function openViewNeedsIdentityAttach(
  resumed: OpenViewIdentitySnapshot,
  identity: {
    email?: string | null | undefined;
    name?: string | null | undefined;
  },
): boolean {
  const incomingName = identity.name?.trim() || null;
  const incomingEmail = normalizeViewerEmail(identity.email);
  if (!incomingName && !incomingEmail) return false;

  if (incomingName && !resumed.viewerName?.trim()) return true;
  if (incomingEmail && !resumed.viewerEmail?.trim()) return true;
  return false;
}

export type IdentityAttachPatch = {
  viewerName?: string | undefined;
  viewerEmail?: string | undefined;
  viewerId?: string | undefined;
  verified?: true | undefined;
};

/** Fill missing identity only - never overwrite non-empty fields. */
export function buildIdentityAttachPatch(
  resumed: OpenViewIdentitySnapshot,
  identity: {
    viewerEmail?: string | null | undefined;
    viewerName?: string | null | undefined;
    viewerId?: string | null | undefined;
    verified?: boolean | undefined;
  },
): IdentityAttachPatch | null {
  const patch: IdentityAttachPatch = {};
  const name = identity.viewerName?.trim() || null;
  const email = normalizeViewerEmail(identity.viewerEmail);
  const viewerId = identity.viewerId?.trim() || null;

  if (name && !resumed.viewerName?.trim()) {
    patch.viewerName = name;
  }

  if (email && !resumed.viewerEmail?.trim()) {
    patch.viewerEmail = email;
    if (viewerId && !resumed.viewerId) {
      patch.viewerId = viewerId;
    }
  }

  // Verified only when the proven email matches the stored one (or is the
  // one this patch writes): never mark a row verified for someone else's
  // proven inbox.
  const provenMatchesStored =
    !!email &&
    !!resumed.viewerEmail?.trim() &&
    normalizeViewerEmail(resumed.viewerEmail) === email;
  if (
    identity.verified &&
    Object.keys(patch).length > 0 &&
    (patch.viewerEmail || provenMatchesStored)
  ) {
    patch.verified = true;
  }

  return Object.keys(patch).length > 0 ? patch : null;
}
