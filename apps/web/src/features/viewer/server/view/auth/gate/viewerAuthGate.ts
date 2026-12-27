import type { LinkAudienceType } from "@hvelv/db/enums";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { and, db, eq, lt, sql, verificationId } from "@hvelv/db";
import { Verification } from "@hvelv/db/schema";
import { normalizeEmail } from "@hvelv/shared/lib/recipientEmails";

import { agreementPageReadiness } from "@/features/agreements/shared";
import { hashToken } from "@/features/auth/server";
import { featureAllowed } from "@/features/billing/server";
import { inviteSkipsOtp, isInviteProof } from "@/features/sharing/server";
import {
  normalizeViewerName,
  readAcceptanceToken,
  verifyAcceptanceToken,
  type AgreementAcceptanceMetadata,
} from "@/features/viewer/server/utils/tokens/agreementAcceptance";
import {
  issueViewOtp,
  viewOtpId,
} from "@/features/viewer/server/utils/tokens/issueViewOtp";
import {
  mintViewAuthToken,
  resolveViewAuthToken,
} from "@/features/viewer/server/utils/tokens/mintViewAuthToken";
import {
  gateViewPassword,
  passwordFingerprint,
  setViewPasswordCookie,
} from "@/features/viewer/server/utils/tokens/viewPasswordProof";
import {
  linkAgreementDocumentId,
  linkEmailAccess,
  linkHasPassword,
} from "@/features/viewer/shared/view/links/access/linkAccess";
import { isPartitionedEmbedContext } from "@/lib/api/httpOnlyCookie";
import { auditAccessDenied } from "@/lib/audit/dataroomViewerAudit";
import { queueAccessPolicyAlert } from "@/lib/emails/sendAccessAlert";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";

const OTP_MAX_ATTEMPTS = 5;

/** Only a populated, enabled access list forces OTP verification. */
export function accessListsRequireVerifiedEmail(link: {
  enableAllowList?: boolean | null | undefined;
  allowList: readonly string[] | null;
  enableDenyList?: boolean | null | undefined;
  denyList: readonly string[] | null;
}): boolean {
  return (
    (link.enableAllowList === true && (link.allowList?.length ?? 0) > 0) ||
    (link.enableDenyList === true && (link.denyList?.length ?? 0) > 0)
  );
}
type ViewerLinkPolicy = {
  id: string;
  name: string | null;
  organizationId: string;
  dataRoomId?: string | null | undefined;
  documentId: string | null | undefined;
  allowList: string[] | null;
  denyList: string[] | null;
  password: string | null;
  enablePassword?: boolean | null | undefined;
  emailProtected?: boolean | null | undefined;
  emailAuthenticated: boolean | null;
  enableAgreement: boolean | null;
  agreementDocumentId: string | null;
  enableAllowList?: boolean | null | undefined;
  enableDenyList?: boolean | null | undefined;
  audienceType?: LinkAudienceType | null | undefined;
  groupId?: string | null | undefined;
  groupAllowForEveryone?: boolean | null | undefined;
};
export type ViewerSessionHint = {
  sessionId?: string | undefined;
  viewerEmail?: string | undefined;
};
function forbiddenAllowDeny(
  link: ViewerLinkPolicy,
  email: string | undefined,
  reason: "BLOCK_LIST_HIT" | "ALLOW_LIST_MISS",
) {
  auditAccessDenied({
    organizationId: link.organizationId,
    dataroomId: link.dataRoomId ?? null,
    linkId: link.id,
    groupId: link.groupId ?? null,
    actor: { email },
    reason: reason.toLowerCase(),
  });
  queueAccessPolicyAlert({
    organizationId: link.organizationId,
    linkId: link.id,
    linkName: link.name || "Untitled Link",
    attemptedEmail: email ?? "(unauthenticated)",
    reason,
  });
  return NextResponse.json(
    {
      message: "You don't have permission to access this content.",
      code: "AUTH_FORBIDDEN",
    },
    { status: 403 },
  );
}
/** Allow/deny list gate shared by /api/view and /api/view-dataroom. */
function checkViewerAllowDenyList(
  link: ViewerLinkPolicy,
  email: string | undefined,
): NextResponse | null {
  const access = linkEmailAccess(link, email);
  if (access.allowed) return null;
  return forbiddenAllowDeny(
    link,
    email,
    access.reason === "denied" ? "BLOCK_LIST_HIT" : "ALLOW_LIST_MISS",
  );
}
/** An emailed invite proves inbox access on links that do not ask for a code. */
async function inviteVerifiesEmail(args: {
  invite: string | undefined;
  linkId: string;
  email: string | undefined;
  link: ViewerLinkPolicy;
}): Promise<boolean> {
  const { invite, linkId, email, link } = args;
  if (!email?.trim() || !invite) return false;
  if (!inviteSkipsOtp(Boolean(link.emailAuthenticated))) return false;
  return isInviteProof(invite, linkId, email);
}
/** A token minted under the link's current policy stands in for the OTP. */
async function resolveSoftEmailAuthToken(args: {
  token: string | undefined;
  code: string | undefined;
  link: ViewerLinkPolicy;
  email: string | undefined;
}): Promise<{
  emailOk: boolean;
  plainAuthToken?: string | undefined;
}> {
  const { token, code, link, email } = args;
  if (!token || code || !email?.trim()) {
    return { emailOk: false };
  }
  const resolved = await resolveViewAuthToken({
    token,
    link,
    email,
  });
  if (!resolved.ok) return { emailOk: false };
  return { emailOk: true, plainAuthToken: token };
}
type AuthResponseBody = {
  type?: string | undefined;
  message: string;
  code?: string | undefined;
  resetVerification?: boolean | undefined;
  sessionId?: string | undefined;
  viewerEmail?: string | undefined;
};

/** The session hint lets the client resume the view it already started. */
function authResponse(
  body: AuthResponseBody,
  status: number,
  sessionHint?: ViewerSessionHint,
): NextResponse {
  const payload = { ...body };
  if (sessionHint?.sessionId) payload.sessionId = sessionHint.sessionId;
  if (sessionHint?.viewerEmail) payload.viewerEmail = sessionHint.viewerEmail;
  return NextResponse.json(payload, { status });
}

function otpChallengeResponse(
  sessionHint?: ViewerSessionHint,
  withPasswordCookie?: {
    linkId: string;
    email: string;
    passwordFingerprint: string;
    partitioned?: boolean | undefined;
  },
) {
  const response = authResponse(
    { type: "email-verification", message: "Verification email sent." },
    200,
    sessionHint,
  );
  return withPasswordCookie
    ? setViewPasswordCookie(response, withPasswordCookie)
    : response;
}

function agreementErrorResponse(sessionHint?: ViewerSessionHint) {
  return authResponse(
    {
      message: "Please accept the agreement to continue.",
      code: "AUTH_AGREEMENT_REQUIRED",
    },
    400,
    sessionHint,
  );
}

/** Replacement window: primary flipped but pages not rendered yet. Distinct
 *  from "accept first" so viewers (and support) see a transient state. */
function agreementProcessingResponse(sessionHint?: ViewerSessionHint) {
  return authResponse(
    {
      message: "The agreement is being updated. Please try again in a moment.",
      code: "AUTH_AGREEMENT_PROCESSING",
    },
    409,
    sessionHint,
  );
}

function passwordErrorResponse(
  passwordGate: {
    message: string;
    code?: string | undefined;
    status: number;
  },
  sessionHint?: ViewerSessionHint,
) {
  return authResponse(
    { message: passwordGate.message, code: passwordGate.code },
    passwordGate.status,
    sessionHint,
  );
}

function emailRequiredResponse() {
  return NextResponse.json(
    { message: "Email is required.", code: "AUTH_EMAIL_REQUIRED" },
    { status: 400 },
  );
}

function viewerNameRequiredResponse(sessionHint?: ViewerSessionHint) {
  return authResponse(
    {
      message: "Name is required to continue.",
      code: "AUTH_NAME_REQUIRED",
    },
    400,
    sessionHint,
  );
}

async function runViewerEmailAuthGate(args: {
  request: NextRequest;
  link: ViewerLinkPolicy;
  linkId: string;
  email: string | undefined;
  viewerName: string | undefined;
  password: string | undefined;
  code: string | undefined;
  emailOk: boolean;
  /** Inbox ownership already proven by an emailed invite link. */
  inviteVerified?: boolean | undefined;
  sessionHint?: ViewerSessionHint | undefined;
  /** The dataroom route resumes a session, so its errors carry the hint. */
  mode?: "document" | "dataroom" | undefined;
}): Promise<
  | NextResponse
  | {
      plainAuthToken?: string | undefined;
      isEmailVerified: boolean;
      emailOk: boolean;
      agreementAcceptance: AgreementAcceptanceMetadata | null;
    }
> {
  const {
    request,
    link,
    linkId,
    email,
    viewerName,
    password,
    code,
    emailOk: initialEmailOk,
  } = args;
  let emailOk = initialEmailOk;
  let plainAuthToken: string | undefined;
  let isEmailVerified = false;
  let agreementAcceptance: AgreementAcceptanceMetadata | null = null;
  const emailAuth = Boolean(link.emailAuthenticated);
  const isDataroomMode = args.mode === "dataroom";
  const linkPassword = link.password ?? "";
  const denyAudit = (reason: string) => {
    if (link.organizationId) {
      auditAccessDenied({
        organizationId: link.organizationId,
        dataroomId: link.dataRoomId ?? null,
        linkId,
        groupId: link.groupId ?? null,
        actor: { email },
        reason,
        req: request,
      });
    }
  };
  if (linkHasPassword(link) && !emailOk) {
    const passwordGate = await gateViewPassword({
      request,
      linkId,
      email,
      password,
      linkPassword,
    });
    if (!passwordGate.ok) {
      denyAudit("wrong_password");
      return passwordErrorResponse(passwordGate, args.sessionHint);
    }
  }

  // Lists are checked after the password so addresses cannot be probed
  // against them without it.
  const allowDenyBlock = checkViewerAllowDenyList(link, email);
  if (allowDenyBlock) return allowDenyBlock;

  // Fail closed when the agreement is gone or the plan lost the feature:
  // serving the content ungated would silently drop the configured legal gate.
  const agreementDocumentId = linkAgreementDocumentId(link);
  const agreementAttached = Boolean(agreementDocumentId);
  const agreementUnavailable =
    Boolean(link.enableAgreement) && !agreementAttached;
  if (
    agreementUnavailable ||
    (agreementAttached &&
      !(await featureAllowed(link.organizationId, "oneClickNda")))
  ) {
    denyAudit("agreement_unavailable");
    return NextResponse.json(
      {
        message: "This link is currently unavailable.",
        code: "AUTH_AGREEMENT_UNAVAILABLE",
      },
      { status: 403 },
    );
  }
  // Agreements always require a proven inbox (acceptance mints consent
  // against the claimed email). GROUP links fail closed the same way:
  // admission trusts the persistent Viewer.verified flag.
  const groupRequiresVerifiedEmail =
    link.audienceType === "GROUP" &&
    Boolean(link.groupId) &&
    link.groupAllowForEveryone !== true;
  const accessListRequiresVerifiedEmail = accessListsRequireVerifiedEmail(link);
  const requiresVerifiedEmail =
    emailAuth ||
    agreementAttached ||
    groupRequiresVerifiedEmail ||
    accessListRequiresVerifiedEmail;
  const inviteVerified = Boolean(args.inviteVerified);
  let codeVerified = false;
  if (requiresVerifiedEmail && !code && !emailOk && !inviteVerified) {
    if (!email || email.trim() === "") {
      return emailRequiredResponse();
    }
    const otpIssue = await issueViewOtp(linkId, email);
    if (!otpIssue.ok) return otpIssue.response;
    return otpChallengeResponse(
      args.sessionHint,
      isDataroomMode || link.password
        ? {
            linkId,
            email,
            passwordFingerprint: passwordFingerprint(link.password),
            partitioned: isPartitionedEmbedContext(request),
          }
        : undefined,
    );
  }
  if (requiresVerifiedEmail && code) {
    if (!email || email.trim() === "") {
      return emailRequiredResponse();
    }
    const numericCode = code.replace(/\D/g, "");
    if (numericCode.length !== 6 || numericCode !== code) {
      denyAudit("otp_invalid");
      return NextResponse.json(
        {
          message: "Invalid verification code. Code must contain only numbers.",
          resetVerification: true,
        },
        { status: 400 },
      );
    }
    const verification = await db.query.Verification.findFirst({
      columns: { id: true, expiresAt: true, value: true, attempts: true },
      where: {
        identifier: verificationId("otp", viewOtpId(linkId, email), linkId),
      },
    });
    if (!verification) {
      denyAudit("otp_invalid");
      return NextResponse.json(
        {
          message: "Invalid verification code. Please request a new code.",
          resetVerification: true,
        },
        { status: 401 },
      );
    }
    if (new Date() > verification.expiresAt) {
      await db.delete(Verification).where(eq(Verification.id, verification.id));
      denyAudit("otp_expired");
      return NextResponse.json(
        {
          message: "Verification code has expired. Please request a new code.",
          resetVerification: true,
        },
        { status: 401 },
      );
    }
    if (verification.attempts >= OTP_MAX_ATTEMPTS) {
      await db.delete(Verification).where(eq(Verification.id, verification.id));
      denyAudit("otp_too_many_attempts");
      return NextResponse.json(
        {
          message: "Too many attempts. Please request a new code.",
          resetVerification: true,
        },
        { status: 429 },
      );
    }
    if (!secureEqual(verification.value, hashToken(numericCode))) {
      // The increment and the cap are one statement, so parallel guesses
      // cannot each read the same attempt count and slip past the limit.
      const counted = await db
        .update(Verification)
        .set({ attempts: sql`${Verification.attempts} + 1` })
        .where(
          and(
            eq(Verification.id, verification.id),
            lt(Verification.attempts, OTP_MAX_ATTEMPTS),
          ),
        )
        .returning({ attempts: Verification.attempts });
      if (counted.length === 0) {
        await db
          .delete(Verification)
          .where(eq(Verification.id, verification.id));
        denyAudit("otp_too_many_attempts");
        return NextResponse.json(
          {
            message: "Too many attempts. Please request a new code.",
            resetVerification: true,
          },
          { status: 429 },
        );
      }
      denyAudit("otp_invalid");
      return NextResponse.json(
        {
          message: "Incorrect verification code. Please try again.",
          code: "OTP_INVALID",
        },
        { status: 401 },
      );
    }
    // Consume the code: only the request that deletes the row may proceed,
    // so the same code cannot be redeemed twice in parallel.
    const redeemed = await db
      .delete(Verification)
      .where(eq(Verification.id, verification.id))
      .returning({ id: Verification.id });
    if (redeemed.length === 0) {
      denyAudit("otp_invalid");
      return NextResponse.json(
        {
          message: "Invalid verification code. Please request a new code.",
          resetVerification: true,
        },
        { status: 401 },
      );
    }
    plainAuthToken = await mintViewAuthToken(link, email);
    isEmailVerified = true;
    emailOk = true;
    codeVerified = true;
  }
  if (agreementAttached && agreementDocumentId) {
    if (!viewerName) {
      return viewerNameRequiredResponse(
        isDataroomMode ? args.sessionHint : undefined,
      );
    }
    if (requiresVerifiedEmail && !codeVerified && !emailOk && !inviteVerified) {
      return agreementErrorResponse(
        isDataroomMode ? args.sessionHint : undefined,
      );
    }
    const agreement = await db.query.document.findFirst({
      columns: { isAgreement: true, isArchived: true },
      where: {
        id: agreementDocumentId,
        ...(link.organizationId ? { organizationId: link.organizationId } : {}),
        isAgreement: true,
        isArchived: false,
        status: "active",
        deletedAt: { isNull: true },
      },
      with: {
        DocumentVersions: {
          columns: {
            id: true,
            hasPages: true,
            pageCount: true,
            processingStatus: true,
            processingError: true,
          },
          where: { isPrimary: true },
          orderBy: { versionNumber: "desc" },
          limit: 1,
        },
      },
    });
    // Blind acceptance during the processing window binds consent to a
    // version the viewer cannot read yet: refuse until pages exist. A failed
    // or empty version is terminal, not "still processing".
    const readiness = agreementPageReadiness(agreement?.DocumentVersions[0]);
    if (agreement && !readiness.ready) {
      if (readiness.reason === "failed" || readiness.reason === "empty") {
        return NextResponse.json(
          {
            message:
              readiness.reason === "failed"
                ? "The agreement could not be processed. Please contact the sender."
                : "The agreement has no viewable pages. Please contact the sender.",
            code: "AUTH_AGREEMENT_UNAVAILABLE",
          },
          { status: 409 },
        );
      }
      return agreementProcessingResponse(
        isDataroomMode ? args.sessionHint : undefined,
      );
    }
    const documentVersionId = agreement?.DocumentVersions[0]?.id;
    const acceptanceToken = readAcceptanceToken(request, linkId);
    const acceptance =
      documentVersionId && acceptanceToken && email
        ? verifyAcceptanceToken({
            token: acceptanceToken,
            expectedLinkId: linkId,
            expectedAgreementDocumentId: agreementDocumentId,
            expectedDocumentVersionId: documentVersionId,
            expectedViewerEmail: email,
            expectedViewerName: viewerName,
          })
        : null;
    if (!acceptance) {
      return agreementErrorResponse(
        isDataroomMode ? args.sessionHint : undefined,
      );
    }
    agreementAcceptance = {
      acceptedAt: acceptance.acceptedAt,
      documentVersionId: acceptance.documentVersionId,
      viewerEmail: acceptance.viewerEmail,
      viewerName: acceptance.viewerName,
      jti: acceptance.jti,
    };
  }
  return {
    plainAuthToken,
    isEmailVerified: isEmailVerified || inviteVerified,
    emailOk,
    agreementAcceptance,
  };
}
export async function runViewerLinkAuthFlow(args: {
  request: NextRequest;
  link: ViewerLinkPolicy;
  linkId: string;
  email: string | undefined;
  viewerName: string | undefined;
  password: string | undefined;
  code: string | undefined;
  token: string | undefined;
  invite: string | undefined;
  requiresEmail: boolean;
  mode?: "document" | "dataroom" | undefined;
  sessionHint?: ViewerSessionHint | undefined;
}): Promise<
  | NextResponse
  | {
      plainAuthToken?: string | undefined;
      isEmailVerified: boolean;
      emailOk: boolean;
      agreementAcceptance: AgreementAcceptanceMetadata | null;
    }
> {
  const requiresEmail =
    args.requiresEmail || Boolean(linkAgreementDocumentId(args.link));
  const viewerName = normalizeViewerName(args.viewerName);
  if (requiresEmail) {
    if (!args.email || args.email.trim() === "") {
      return emailRequiredResponse();
    }
    if (normalizeEmail(args.email) === null) {
      return NextResponse.json(
        { message: "Invalid email address.", code: "AUTH_EMAIL_INVALID" },
        { status: 400 },
      );
    }
  }
  let plainAuthToken: string | undefined;
  let isEmailVerified = false;
  const inviteVerified = await inviteVerifiesEmail({
    invite: args.invite,
    linkId: args.linkId,
    email: args.email,
    link: args.link,
  });
  if (inviteVerified) {
    isEmailVerified = true;
  }
  const softAuth = await resolveSoftEmailAuthToken({
    token: args.token,
    code: args.code,
    link: args.link,
    email: args.email,
  });
  let emailOk = softAuth.emailOk;
  if (softAuth.plainAuthToken) {
    plainAuthToken = softAuth.plainAuthToken;
    isEmailVerified = true;
  }
  const authGate = await runViewerEmailAuthGate({
    request: args.request,
    link: args.link,
    linkId: args.linkId,
    email: args.email,
    viewerName,
    password: args.password,
    code: args.code,
    emailOk,
    inviteVerified,
    mode: args.mode,
    sessionHint: args.sessionHint,
  });
  if (authGate instanceof Response) return authGate;
  if (authGate.plainAuthToken) plainAuthToken = authGate.plainAuthToken;
  isEmailVerified = authGate.isEmailVerified || isEmailVerified;
  emailOk = authGate.emailOk;
  return {
    plainAuthToken,
    isEmailVerified,
    emailOk,
    agreementAcceptance: authGate.agreementAcceptance,
  };
}
