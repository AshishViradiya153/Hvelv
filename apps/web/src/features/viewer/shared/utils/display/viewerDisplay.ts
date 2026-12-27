import { initials } from "@hvelv/shared/lib/initials";

import { defined } from "@/lib/defined";

export function getViewerDisplayLabel(
  viewer: {
    lastViewerName?: string | null | undefined;
    email: string;
  },
  fallback: string,
): string {
  return viewer.lastViewerName?.trim() || viewer.email || fallback;
}
export function getViewerDisplayName(
  name: string | null | undefined,
  email: string | null | undefined,
  fallback: string,
): string {
  const trimmedName = name?.trim() || null;
  const trimmedEmail = email?.trim() || null;
  return (
    trimmedName ||
    (trimmedEmail ? defined(trimmedEmail.split("@")[0]) : fallback)
  );
}
export function getViewerInitials(
  name: string | null | undefined,
  email: string | null | undefined,
): string {
  return initials(name, email);
}
/** Dataroom links carry no documentId, so prefer the opened one. */
export function proofDocumentId(
  openedId: string | null | undefined,
  linkDocId: string | null | undefined,
): string | null {
  return openedId || linkDocId || null;
}
