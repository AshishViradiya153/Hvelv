import "server-only";

import { db, eq, putVerification, verificationId } from "@hvelv/db";
import { Verification } from "@hvelv/db/schema";

import { newId } from "@/features/auth";
import { hashToken } from "@/features/auth/server";
import {
  policyHash,
  type LinkPolicy,
} from "@/features/viewer/server/session/resolveSession";

type TokenLink = LinkPolicy & { id: string; organizationId: string };

/** Keyed by the link's policy hash, so any access-policy change voids old tokens. */
function viewAuthTokenId(link: TokenLink, subject: string): string {
  return `${link.id}:${link.organizationId}:${subject.trim().toLowerCase()}:${policyHash(link)}`;
}

/** `subject` is the recipient's email (or a fixed id for anonymous collect links). */
export async function mintViewAuthToken(
  link: TokenLink,
  subject: string,
): Promise<string> {
  const plainAuthToken = newId("email");
  // Elapsed-duration TTL (not wall-clock +23h, which wobbles across DST).
  const tokenExpiresAt = new Date(Date.now() + 23 * 3_600_000);

  // One live token per (link, policy, recipient); the upsert keeps it that way
  // when two requests mint at the same time.
  await putVerification(db, {
    namespace: "linkVerification",
    id: viewAuthTokenId(link, subject),
    scope: link.id,
    value: hashToken(plainAuthToken),
    expiresAt: tokenExpiresAt,
  });

  return plainAuthToken;
}

export async function resolveViewAuthToken(input: {
  token: string;
  link: TokenLink;
  email: string;
}): Promise<{ ok: true } | { ok: false; reason: "missing" | "expired" }> {
  const email = input.email.trim();
  if (!email || !input.token.trim()) {
    return { ok: false, reason: "missing" };
  }

  const hashedToken = hashToken(input.token.trim());
  const verification = await db.query.Verification.findFirst({
    columns: { id: true, expiresAt: true },
    where: {
      identifier: verificationId(
        "linkVerification",
        viewAuthTokenId(input.link, email),
        input.link.id,
      ),
      value: hashedToken,
    },
  });

  if (!verification) {
    return { ok: false, reason: "missing" };
  }

  if (new Date() > verification.expiresAt) {
    await db.delete(Verification).where(eq(Verification.id, verification.id));
    return { ok: false, reason: "expired" };
  }

  return { ok: true };
}
