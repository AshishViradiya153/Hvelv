import type { LinkAudienceType } from "@hvelv/db/enums";
import {
  canonicalEmail,
  normalizeEmail,
} from "@hvelv/shared/lib/recipientEmails";

import { isEmailMatched } from "@/features/auth";

export type LinkAccessFields = {
  documentId?: string | null | undefined;
  document?: { isAgreement?: boolean | null | undefined } | null | undefined;
  password?: string | null | undefined;
  enablePassword?: boolean | null | undefined;
  emailProtected?: boolean | null | undefined;
  emailAuthenticated?: boolean | null | undefined;
  enableAgreement?: boolean | null | undefined;
  agreementDocumentId?: string | null | undefined;
  allowList?: Array<unknown> | null | undefined;
  denyList?: Array<unknown> | null | undefined;
  enableAllowList?: boolean | null | undefined;
  enableDenyList?: boolean | null | undefined;
  audienceType?: LinkAudienceType | null | undefined;
  groupId?: string | null | undefined;
  groupAllowForEveryone?: boolean | null | undefined;
};

export function linkAgreementDocumentId(link: LinkAccessFields): string | null {
  if (link.enableAgreement && link.agreementDocumentId) {
    return link.agreementDocumentId;
  }
  return null;
}

/** The link's password gate, whether the password is set or only enabled. */
export function linkHasPassword(link: LinkAccessFields): boolean {
  return Boolean(link.enablePassword || link.password);
}

/** The enable flag is authoritative; a list is active even while empty. */
function linkAllowListActive(link: LinkAccessFields): boolean {
  return link.enableAllowList === true;
}

function linkDenyListActive(link: LinkAccessFields): boolean {
  return link.enableDenyList === true;
}

/** How the link's allow and deny lists judge an address. */
export type LinkEmailAccess =
  | { allowed: true }
  | { allowed: false; reason: "no_email" | "denied" | "not_allowed" };

function listHolds(address: string, entry: unknown): boolean {
  return typeof entry === "string" && isEmailMatched(address, entry);
}

/** Allow/deny lists applied everywhere: an active allow list blocks an address-less visitor. */
export function linkEmailAccess(
  link: LinkAccessFields,
  email: string | null | undefined,
): LinkEmailAccess {
  const address = email?.trim() ?? "";
  if (!address) {
    return linkAllowListActive(link)
      ? { allowed: false, reason: "no_email" }
      : { allowed: true };
  }
  if (
    linkDenyListActive(link) &&
    (link.denyList ?? []).some((entry) => listHolds(address, entry))
  ) {
    return { allowed: false, reason: "denied" };
  }
  if (
    linkAllowListActive(link) &&
    !(link.allowList ?? []).some((entry) => listHolds(address, entry))
  ) {
    return { allowed: false, reason: "not_allowed" };
  }
  return { allowed: true };
}

export function linkRequiresEmail(link: LinkAccessFields): boolean {
  return Boolean(
    link.emailProtected ||
    link.emailAuthenticated ||
    linkAllowListActive(link) ||
    linkDenyListActive(link) ||
    Boolean(linkAgreementDocumentId(link)),
  );
}

function shouldAttachViewerEmail(
  link: LinkAccessFields,
  inviteToken?: string | null,
): boolean {
  return linkRequiresEmail(link) || Boolean(inviteToken);
}

export function viewerEmailForApi(
  link: LinkAccessFields,
  inviteToken?: string | null,
  fallbackEmail?: string | null,
): string {
  return shouldAttachViewerEmail(link, inviteToken)
    ? fallbackEmail?.trim() || ""
    : "";
}

/** Closed GROUP links require a verified email even with no other gate set. */
export function isClosedGroupLink(link: LinkAccessFields): boolean {
  return (
    link.audienceType === "GROUP" &&
    Boolean(link.groupId) &&
    link.groupAllowForEveryone !== true
  );
}

export function linkHasViewerGate(link: LinkAccessFields): boolean {
  return Boolean(
    linkHasPassword(link) ||
    linkRequiresEmail(link) ||
    linkAgreementDocumentId(link) ||
    isClosedGroupLink(link),
  );
}

export type LinkDocumentProfile = {
  isAgreement: boolean;
  type: string | null;
  contentType: string | null;
  downloadOnly: boolean;
  fileSize: number | null;
  viewOrientation: "HORIZONTAL" | "VERTICAL";
  externalUri: string | null;
  name: string;
};

/** Strip document metadata from the client payload until the viewer
 * authenticates. The agreement's name/isAgreement stay available on
 * `agreementDocument` for the auth screen; the view document is redacted. */
export function redactPreAuthLink<
  T extends LinkAccessFields & { document: LinkDocumentProfile | null },
>(link: T): T {
  if (!linkHasViewerGate(link) || !link.document) return link;
  return { ...link, document: null };
}

export function isDocumentLinkType(linkType: string): boolean {
  return linkType === "DOCUMENT_LINK" || linkType === "DOCUMENT_PERSONAL_LINK";
}

export function inviteParamsEmailFallback(
  link: LinkAccessFields,
  fallback: string | null | undefined,
): string | null {
  return shouldAttachViewerEmail(link) ? fallback?.trim() || null : null;
}

export function isOpenDocumentLink(
  link: LinkAccessFields,
  linkType: string,
): boolean {
  return !linkHasViewerGate(link) && isDocumentLinkType(linkType);
}
export type SsrOpenDocumentGate = {
  isAgreement?: boolean | null | undefined;
  firstName?: string | string[] | null | undefined;
  email?: string | string[] | null | undefined;
};

export type OpenDocSsrIdentity = {
  viewerName: string;
  viewerEmail: string | null;
};

function firstSearchParam(value: string | string[] | null | undefined): string {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    for (const v of value) {
      if (typeof v === "string" && v.trim()) return v.trim();
    }
  }
  return "";
}

function searchParamPresent(
  value: string | string[] | null | undefined,
): boolean {
  return firstSearchParam(value).length > 0;
}

export function shouldSkipAnonOpenDocSsr(gate: SsrOpenDocumentGate): boolean {
  return (
    Boolean(gate.isAgreement) ||
    searchParamPresent(gate.firstName) ||
    searchParamPresent(gate.email)
  );
}

function isPrefillAuthReady(input: {
  firstName: string;
  email?: string | null | undefined;
}): boolean {
  if (!input.firstName.trim()) return false;
  const email = input.email?.trim();
  if (email && normalizeEmail(email) === null) return false;
  return true;
}

export function openDocSsrIdentity(
  gate: Pick<SsrOpenDocumentGate, "firstName" | "email">,
): OpenDocSsrIdentity | null {
  const viewerName = firstSearchParam(gate.firstName);
  const rawEmail = firstSearchParam(gate.email);
  if (
    !isPrefillAuthReady({
      firstName: viewerName,
      email: rawEmail || null,
    })
  ) {
    return null;
  }
  return {
    viewerName,
    viewerEmail: rawEmail ? canonicalEmail(rawEmail) : null,
  };
}

export function canSsrIdentifiedOpenDoc(gate: SsrOpenDocumentGate): boolean {
  return openDocSsrIdentity(gate) !== null;
}
