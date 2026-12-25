import "server-only";

import { createHmac } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";

import { env } from "@hvelv/env";

import {
  APP_VERIFICATION_PREDICATE,
  Verification,
} from "../drizzle/schema/auth.js";
import type { DbOrTx } from "./tx.js";

const DIGEST_DOMAIN = "verification-identifier:v1";

function verificationDigest(value: string): string {
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET must be set");
  }
  return (
    "vt_" +
    createHmac("sha256", `${DIGEST_DOMAIN}:${secret}`)
      .update(value)
      .digest("hex")
  );
}

export function digestIdentifier(identifier: string): string {
  const idx = identifier.indexOf(":");
  if (idx <= 0) {
    return verificationDigest(identifier);
  }
  const prefix = identifier.slice(0, idx);
  return `${prefix}:${verificationDigest(identifier)}`;
}

const VERIFICATION_NAMESPACES = {
  otp: "otp",
  linkVerification: "link-verification",
  linkPreview: "link-preview",
  twoFactorEnrollment: "2fa-enroll",
  twoFactorRecovery: "2fa-recovery",
  pendingPasskeyLogin: "pending-passkey-login",
  totpReplay: "totp-replay",
  viewAssetBootstrap: "view-asset-bootstrap",
} as const;

type VerificationNamespace = keyof typeof VERIFICATION_NAMESPACES;

export function verificationScopePrefix(
  namespace: VerificationNamespace,
  scope: string,
): string {
  return `${VERIFICATION_NAMESPACES[namespace]}:${encodeURIComponent(scope)}:`;
}

export function verificationId(
  namespace: VerificationNamespace,
  id: string,
  scope?: string,
): string {
  const ns = VERIFICATION_NAMESPACES[namespace];
  if (!scope) return digestIdentifier(`${ns}:${id}`);
  const prefix = verificationScopePrefix(namespace, scope);
  return `${prefix}${verificationDigest(`${prefix}${id}`)}`;
}

export async function putVerification(
  client: DbOrTx,
  args: {
    namespace: VerificationNamespace;
    id: string;
    value: string;
    expiresAt: Date;
    scope?: string | undefined;
  },
): Promise<void> {
  await client
    .insert(Verification)
    .values({
      identifier: verificationId(args.namespace, args.id, args.scope),
      value: args.value,
      expiresAt: args.expiresAt,
    })
    .onConflictDoUpdate({
      target: Verification.identifier,
      targetWhere: APP_VERIFICATION_PREDICATE,
      set: {
        value: args.value,
        expiresAt: args.expiresAt,
        attempts: 0,
      },
    });
}

/** The row for a namespaced id, if there is one. Expiry is NOT filtered
 * here: callers distinguish missing vs expired (expired-token cleanup,
 * enrollment-expired codes) and enforce `expiresAt` themselves. */
export async function readVerification(
  client: DbOrTx,
  namespace: VerificationNamespace,
  id: string,
  scope?: string,
): Promise<{ value: string; expiresAt: Date } | null> {
  const row = await client.query.Verification.findFirst({
    columns: { value: true, expiresAt: true },
    where: {
      RAW: (t) =>
        sql`${t.identifier} = ${verificationId(namespace, id, scope)}`,
    },
  });
  return row ? { value: row.value, expiresAt: row.expiresAt } : null;
}

/** Removes the live row for a namespaced id. */
export async function deleteVerification(
  client: DbOrTx,
  namespace: VerificationNamespace,
  id: string,
  scope?: string,
): Promise<void> {
  await client
    .delete(Verification)
    .where(eq(Verification.identifier, verificationId(namespace, id, scope)));
}

/** Deletes only if the stored value is still ours: a concurrent upsert wins. */
export async function deleteVerificationIfValue(
  client: DbOrTx,
  args: {
    namespace: VerificationNamespace;
    id: string;
    value: string;
    scope?: string | undefined;
  },
): Promise<boolean> {
  const deleted = await client
    .delete(Verification)
    .where(
      and(
        eq(
          Verification.identifier,
          verificationId(args.namespace, args.id, args.scope),
        ),
        eq(Verification.value, args.value),
      ),
    )
    .returning({ id: Verification.id });
  return deleted.length > 0;
}
