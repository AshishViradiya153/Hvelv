import { linkRequiresEmail } from "@/features/viewer/shared/view/links/access/linkAccess.ts";
import type { ClientViewerSession, LinkContext } from "@/lib/actions/linkData";
import { isDataroomShareLink, LINK_TYPE } from "@/lib/constants/linkTypes";

export function getInitialEmail(
  viewerSession?: ClientViewerSession | null,
  searchParamsEmail?: string,
  storedEmail?: string,
  userEmail?: string | null,
): string {
  const sessionEmail = viewerSession?.email?.trim();
  if (sessionEmail) return sessionEmail;

  if (searchParamsEmail) return searchParamsEmail;

  const appEmail = userEmail?.trim();
  if (appEmail) return appEmail;

  const trimmedStoredEmail = storedEmail?.trim();
  if (trimmedStoredEmail) return trimmedStoredEmail;

  return "";
}

export function isEmailRequired(link: LinkContext["link"]): boolean {
  if (!link) return false;
  return linkRequiresEmail(link);
}

export function requiresAgreement(link: LinkContext["link"]): boolean {
  if (!link) return false;
  return Boolean(
    link.enableAgreement && link.agreementDocumentId && link.agreementDocument,
  );
}

export function isDataroomLink(
  linkType: string,
  dataRoomId: string | null | undefined,
  documentId?: string,
): boolean {
  return isDataroomShareLink({ linkType, dataRoomId }) && !documentId;
}

/** Collect links may store an upload destination dataroom id - never send it as view scope. */
export function scopeDataRoomId(
  linkType: string | undefined,
  dataRoomId?: string | null,
): string | undefined {
  if (linkType === LINK_TYPE.FILE_REQUEST_LINK) return undefined;
  const trimmed = dataRoomId?.trim();
  return trimmed || undefined;
}
