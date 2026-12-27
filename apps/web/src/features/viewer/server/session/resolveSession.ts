import "server-only";

import type { NextRequest } from "next/server";

import { db } from "@hvelv/db";
import type { LinkAudienceType } from "@hvelv/db/enums";

import { appDigest } from "@/features/auth/server";
import { guardViewerLink } from "@/features/datarooms/server";
import type { SessionRecord } from "@/features/viewer/server/session";
import { sameEmail } from "@/features/viewer/server/view/auth/email/authEmail";
import { groupAccessStillValid } from "@/features/viewer/server/view/auth/gate/authorizeDataroomGroup";
import { assertLinkGroupAvailable } from "@/features/viewer/server/view/auth/gate/linkGroupAccess";
import { sessionMatchesAccess } from "@/features/viewer/shared/session/match.ts";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";
import { getIPFromHeaders } from "@/lib/utils/getIp";

export function requestClientIp(headers: Headers): string {
  return getIPFromHeaders(headers) ?? "";
}

type SessionBase = {
  sessionId: string;
  linkId: string;
  ipAddress: string;
};

type SessionLookupOptions<T extends SessionBase> = {
  request: NextRequest;
  cookieName: string;
  getById: (sessionId: string) => Promise<T | null>;
  guard: (session: T | null, logContext: string) => T | null;
};

export async function resolveSession<T extends SessionBase>(
  opts: SessionLookupOptions<T>,
): Promise<T | null> {
  const sessionIdFromCookie = opts.request.cookies.get(opts.cookieName)?.value;
  if (!sessionIdFromCookie) {
    return null;
  }

  return opts.guard(
    await opts.getById(sessionIdFromCookie),
    sessionIdFromCookie,
  );
}

type SessionReadOptions<T extends SessionRecord> = {
  request: NextRequest;
  cookieName: string;
  getSession: (sessionId: string) => Promise<T | null>;
  link: {
    id: string;
    organizationId: string | null;
    dataRoomId?: string | null | undefined;
  };
  ipMismatch?: "reject" | "log" | undefined;
};

export async function readLinkSession<T extends SessionRecord>(
  opts: SessionReadOptions<T>,
): Promise<T | null> {
  if (!opts.link.organizationId) return null;

  const sessionId = opts.request.cookies.get(opts.cookieName)?.value.trim();
  if (!sessionId) return null;

  const session = await opts.getSession(sessionId);
  if (!session) return null;

  const clientIp = getIPFromHeaders(opts.request.headers);

  if (
    !sessionMatchesAccess(session, {
      linkId: opts.link.id,
      organizationId: opts.link.organizationId,
      clientIp: clientIp ?? null,
      dataRoomId: opts.link.dataRoomId,
      ipMismatch: opts.ipMismatch,
    })
  ) {
    return null;
  }

  return session;
}

type SessionIdentity = {
  email?: string | undefined;
  viewerId?: string | undefined;
};

export async function applySessionIdentity(args: {
  session: SessionIdentity;
  organizationId: string;
  email: string | undefined;
  isEmailVerified: boolean;
}): Promise<{ email: string | undefined; isEmailVerified: boolean }> {
  let { email, isEmailVerified } = args;
  const sessionEmail = args.session.email?.trim();

  if (!sessionEmail) {
    return { email, isEmailVerified };
  }

  if (!email?.trim()) {
    email = sessionEmail;
  }

  // A session may only vouch for the address it owns; otherwise claiming
  // someone else's email would inherit their verified status.
  const canInheritVerification = sameEmail(email, sessionEmail);
  if (!isEmailVerified && canInheritVerification) {
    const viewer = args.session.viewerId
      ? await db.query.Viewer.findFirst({
          columns: { verified: true },
          where: { id: args.session.viewerId },
        })
      : await db.query.Viewer.findFirst({
          columns: { verified: true },
          where: { organizationId: args.organizationId, email: sessionEmail },
        });

    if (viewer?.verified) {
      isEmailVerified = true;
    }
  }

  return { email, isEmailVerified };
}

export type LinkPolicy = {
  documentId: string | null | undefined;
  password?: string | null | undefined;
  enablePassword?: boolean | null | undefined;
  emailProtected?: boolean | null | undefined;
  emailAuthenticated?: boolean | null | undefined;
  enableAgreement?: boolean | null | undefined;
  agreementDocumentId?: string | null | undefined;
  agreementDocumentVersionId?: string | null | undefined;
  allowList?: string[] | null | undefined;
  denyList?: string[] | null | undefined;
  enableAllowList?: boolean | null | undefined;
  enableDenyList?: boolean | null | undefined;
  audienceType?: LinkAudienceType | null | undefined;
  groupId?: string | null | undefined;
  groupAllowForEveryone?: boolean | null | undefined;
};

export type ViewerSessionLink = LinkPolicy & {
  organizationId?: string | null | undefined;
  isActive: boolean;
  isArchived: boolean;
  expiresAt: Date | null;
  domainId: string | null;
  domain: { archived: boolean; verified: boolean } | null;
  dataRoomId: string | null;
  dataRoom: { isArchived: boolean } | null;
  audienceType: LinkAudienceType | null | undefined;
  groupId: string | null | undefined;
};

export async function viewerLinkAllowed(
  link: ViewerSessionLink,
  viewerId: string | null,
): Promise<boolean> {
  try {
    guardViewerLink(link);
    await assertLinkGroupAvailable(link);
    if (link.audienceType === "GROUP") {
      return await groupAccessStillValid({
        audienceType: link.audienceType,
        groupId: link.groupId,
        viewerId,
        organizationId: link.organizationId ?? undefined,
      });
    }
    return true;
  } catch {
    return false;
  }
}

export function policyHash(link: LinkPolicy): string {
  const payload = JSON.stringify({
    // `password` is the real column and already covers password protection.
    password: link.password ?? "",
    emailProtected: Boolean(link.emailProtected),
    emailAuthenticated: Boolean(link.emailAuthenticated),
    enableAgreement: Boolean(link.enableAgreement),
    agreementDocumentId: link.agreementDocumentId ?? "",
    ...(link.agreementDocumentVersionId
      ? { agreementDocumentVersionId: link.agreementDocumentVersionId }
      : {}),
    documentId: link.documentId ?? "",
    enableAllowList: Boolean(link.enableAllowList),
    enableDenyList: Boolean(link.enableDenyList),
    audienceType: link.audienceType ?? "",
    groupId: link.groupId ?? "",
    groupAllowForEveryone: Boolean(link.groupAllowForEveryone),
    allowList: [...(link.allowList ?? [])].map((e) => e.toLowerCase()).sort(),
    denyList: [...(link.denyList ?? [])].map((e) => e.toLowerCase()).sort(),
  });
  // Keyed, so a leaked session row cannot be used to confirm candidate
  // allow-list addresses offline.
  return appDigest("link-policy:v1", payload);
}

/** Every direct Link field `policyHash` covers; groupAllowForEveryone comes from the group. */
const LINK_POLICY_COLUMNS = {
  documentId: true,
  password: true,
  emailProtected: true,
  emailAuthenticated: true,
  enableAgreement: true,
  agreementDocumentId: true,
  enableAllowList: true,
  enableDenyList: true,
  audienceType: true,
  groupId: true,
  allowList: true,
  denyList: true,
} as const;

/** Fresh (never cached) policy, so a session check sees the current settings. */
export async function loadLinkPolicy(
  linkId: string,
  organizationId?: string,
): Promise<LinkPolicy | null> {
  const row = await db.query.Link.findFirst({
    columns: LINK_POLICY_COLUMNS,
    where: organizationId ? { id: linkId, organizationId } : { id: linkId },
    with: {
      document_agreementDocumentId: {
        columns: { id: true },
        with: {
          DocumentVersions: {
            columns: { id: true },
            where: { isPrimary: true },
            orderBy: { versionNumber: "desc" },
            limit: 1,
          },
        },
      },
      ViewerGroup: {
        columns: { allowForEveryone: true },
      },
    },
  });
  if (!row) return null;
  const {
    document_agreementDocumentId: agreementDocument,
    ViewerGroup,
    ...policy
  } = row;
  return {
    ...policy,
    groupAllowForEveryone: ViewerGroup?.allowForEveryone ?? null,
    agreementDocumentVersionId:
      agreementDocument?.DocumentVersions[0]?.id ?? null,
  };
}

export function policyOk(
  session: { policyHash?: string | undefined } | null | undefined,
  link: LinkPolicy,
): boolean {
  // Every session is minted with a hash; one without is stale or forged.
  if (!session?.policyHash) return false;
  return secureEqual(session.policyHash, policyHash(link));
}
