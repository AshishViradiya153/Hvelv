import "server-only";

import type { NextRequest, NextResponse } from "next/server";
import { nanoid } from "nanoid";

import { normalizeEmail } from "@hvelv/shared/lib/recipientEmails";

import { hashToken, scopedSecret } from "@/features/auth/server";
import { isProduction } from "@/lib/env/envAccessors";
import {
  parseSignedToken,
  signTokenPayload,
} from "@/lib/utils/crypto/signedToken";

export const AGREEMENT_ACCEPT_TTL_SEC = 30 * 60;
const AGREEMENT_ACCEPT_COOKIE = "hv_agr";

function cookieName(linkId: string): string {
  return `${AGREEMENT_ACCEPT_COOKIE}_${hashToken(linkId)}`;
}

export type AgreementAcceptancePayload = {
  v: 2;
  jti: string;
  linkId: string;
  agreementDocumentId: string;
  documentVersionId: string;
  viewerEmail: string;
  viewerName: string;
  acceptedAt: number;
  exp: number;
};

export type AgreementAcceptanceMetadata = Pick<
  AgreementAcceptancePayload,
  "acceptedAt" | "documentVersionId" | "viewerEmail" | "viewerName" | "jti"
>;

export type InsertedAgreementAcceptance = AgreementAcceptanceMetadata & {
  id: string;
  replayed?: boolean | undefined;
};

export function normalizeViewerName(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function getSigningSecret(): string {
  return scopedSecret("agreement-acceptance:v2");
}

export function createAcceptanceToken(input: {
  linkId: string;
  agreementDocumentId: string;
  documentVersionId: string;
  viewerEmail: string;
  viewerName: string;
  ttlSeconds?: number | undefined;
}): string {
  const viewerEmail = normalizeEmail(input.viewerEmail);
  const viewerName = normalizeViewerName(input.viewerName);
  if (!input.documentVersionId.trim() || !viewerEmail || !viewerName) {
    throw new Error(
      "Agreement acceptance requires a version, viewer email, and viewer name",
    );
  }
  const ttlSeconds = Math.min(
    input.ttlSeconds ?? AGREEMENT_ACCEPT_TTL_SEC,
    AGREEMENT_ACCEPT_TTL_SEC,
  );
  const now = Math.floor(Date.now() / 1000);
  const payload: AgreementAcceptancePayload = {
    v: 2,
    jti: nanoid(16),
    linkId: input.linkId,
    agreementDocumentId: input.agreementDocumentId,
    documentVersionId: input.documentVersionId,
    viewerEmail,
    viewerName,
    acceptedAt: now,
    exp: now + ttlSeconds,
  };
  return signTokenPayload(payload, getSigningSecret());
}

function agreementCookieOptions(maxAgeSec: number, partitioned?: boolean) {
  return partitioned
    ? {
        path: "/",
        httpOnly: true,
        secure: true,
        sameSite: "none" as const,
        partitioned: true,
        maxAge: maxAgeSec,
      }
    : {
        path: "/",
        httpOnly: true,
        secure: isProduction(),
        sameSite: "lax" as const,
        maxAge: maxAgeSec,
      };
}

export function setAcceptanceCookie(
  response: NextResponse,
  token: string,
  linkId: string,
  maxAgeSec: number = AGREEMENT_ACCEPT_TTL_SEC,
  opts?: { partitioned?: boolean | undefined },
): void {
  response.cookies.set(
    cookieName(linkId),
    token,
    agreementCookieOptions(maxAgeSec, opts?.partitioned),
  );
}

export function clearAcceptanceCookie(
  response: NextResponse,
  linkId: string,
  opts?: { partitioned?: boolean | undefined },
): void {
  response.cookies.set(
    cookieName(linkId),
    "",
    agreementCookieOptions(0, opts?.partitioned),
  );
}

export function readAcceptanceToken(
  request: NextRequest,
  linkId?: string | undefined,
): string | null {
  const scoped = linkId
    ? request.cookies.get(cookieName(linkId))?.value.trim()
    : undefined;
  return scoped || null;
}

export function verifyAcceptanceToken(input: {
  token: string;
  expectedLinkId: string;
  expectedAgreementDocumentId: string;
  expectedDocumentVersionId: string;
  expectedViewerEmail: string;
  expectedViewerName: string;
}): AgreementAcceptancePayload | null {
  const parsed = parseSignedToken(input.token, getSigningSecret());
  if (!parsed || typeof parsed !== "object") return null;
  const payload = parsed as Partial<AgreementAcceptancePayload>;
  const viewerEmail = normalizeEmail(payload.viewerEmail ?? "");
  const expectedViewerEmail = normalizeEmail(input.expectedViewerEmail);
  const viewerName = normalizeViewerName(payload.viewerName);
  const expectedViewerName = normalizeViewerName(input.expectedViewerName);
  if (
    payload.v !== 2 ||
    typeof payload.jti !== "string" ||
    !payload.jti.trim() ||
    typeof payload.linkId !== "string" ||
    typeof payload.agreementDocumentId !== "string" ||
    typeof payload.documentVersionId !== "string" ||
    !payload.documentVersionId.trim() ||
    !viewerEmail ||
    !expectedViewerEmail ||
    !viewerName ||
    !expectedViewerName ||
    typeof payload.acceptedAt !== "number" ||
    !Number.isFinite(payload.acceptedAt) ||
    typeof payload.exp !== "number" ||
    !Number.isFinite(payload.exp)
  ) {
    return null;
  }
  if (payload.linkId !== input.expectedLinkId) return null;
  if (payload.agreementDocumentId !== input.expectedAgreementDocumentId) {
    return null;
  }
  if (payload.documentVersionId !== input.expectedDocumentVersionId)
    return null;
  if (viewerEmail !== expectedViewerEmail) return null;
  if (viewerName !== expectedViewerName) return null;
  if (payload.exp <= Math.floor(Date.now() / 1000)) return null;
  return {
    ...(payload as AgreementAcceptancePayload),
    viewerEmail,
    viewerName,
  };
}
