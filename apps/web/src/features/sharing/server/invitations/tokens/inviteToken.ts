import "server-only";

import { randomUUID } from "node:crypto";

import { hashToken } from "@/features/auth/server";
import { env } from "@/lib/env";
import {
  parseSignedToken,
  signTokenPayload,
} from "@/lib/utils/crypto/signedToken";

export interface InviteTokenPayload {
  jti: string;
  recipientId: string;
  email: string;
  childLinkId: string;
  exp: number;
}

const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function inviteExpiresAt(createdAt: Date): number {
  return createdAt.getTime() + TOKEN_TTL_MS;
}

export function isInviteExpired(
  createdAt: Date,
  nowMs: number = Date.now(),
): boolean {
  return nowMs > inviteExpiresAt(createdAt);
}

function getInviteTokenSecret(): string {
  const secret = env.LINK_INVITATION_TOKEN_SECRET ?? env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("LINK_INVITATION_TOKEN_SECRET is not configured");
  }
  return secret;
}

function createInviteToken(payload: InviteTokenPayload): string {
  return signTokenPayload(payload, getInviteTokenSecret());
}

export function hashInviteToken(token: string): string {
  return hashToken(token);
}

function parseSignedInvitePayload(token: string): InviteTokenPayload | null {
  const parsed = parseSignedToken(token, getInviteTokenSecret());
  if (!parsed) return null;

  const payload = parsed as Partial<InviteTokenPayload>;
  if (
    typeof payload.jti !== "string" ||
    typeof payload.recipientId !== "string" ||
    typeof payload.email !== "string" ||
    typeof payload.childLinkId !== "string" ||
    typeof payload.exp !== "number"
  ) {
    return null;
  }
  return payload as InviteTokenPayload;
}

export function parseInviteToken(token: string): {
  payload: InviteTokenPayload;
  expired: boolean;
} | null {
  const payload = parseSignedInvitePayload(token);
  if (!payload) return null;
  return { payload, expired: Date.now() > payload.exp };
}

function buildInviteTokenPayload(
  recipientId: string,
  email: string,
  childLinkId: string,
  anchorMs: number,
): InviteTokenPayload {
  const normalizedEmail = email.toLowerCase();
  return {
    jti: randomUUID(),
    recipientId,
    email: normalizedEmail,
    childLinkId,
    exp: anchorMs + TOKEN_TTL_MS,
  };
}

export function issueInviteToken(
  recipient: {
    id: string;
    recipientEmail: string;
    createdAt: Date;
  },
  linkId: string,
  opts?: { renewIfExpired?: boolean | undefined },
): { token: string; hash: string } {
  // 30d window anchored to creation; resends rotate but never extend it.
  // Exception: resending an expired invite re-anchors to now, else the
  // emailed token is expired on arrival.
  const anchor =
    opts?.renewIfExpired && isInviteExpired(recipient.createdAt)
      ? Date.now()
      : recipient.createdAt.getTime();
  const token = createInviteToken(
    buildInviteTokenPayload(
      recipient.id,
      recipient.recipientEmail,
      linkId,
      anchor,
    ),
  );
  return { token, hash: hashInviteToken(token) };
}

export function appendInviteToUrl(baseUrl: string, token: string): string {
  try {
    const url = new URL(baseUrl);
    url.searchParams.set("invite", token);
    return url.toString();
  } catch {
    const sep = baseUrl.includes("?") ? "&" : "?";
    return `${baseUrl}${sep}invite=${encodeURIComponent(token)}`;
  }
}
