import "server-only";

import { createHMAC } from "@better-auth/utils/hmac";
import type { GenericEndpointContext } from "better-auth";
import { deleteSessionCookie, expireCookie } from "better-auth/cookies";
import { generateRandomString } from "better-auth/crypto";

import {
  and,
  db,
  digestIdentifier,
  eq,
  inArray,
  putVerification,
  readVerification,
  verificationId,
  type DbOrTx,
} from "@hvelv/db";
import { APP_VERIFICATION_PREDICATE, Verification } from "@hvelv/db/schema";

import { secondaryStorage } from "@/features/auth/server/session/cookies/secondaryStorage";
import {
  TRUST_DEVICE_COOKIE_NAME,
  TRUST_DEVICE_MAX_AGE_SEC,
  TWO_FACTOR_COOKIE_NAME,
  TWO_FACTOR_MAX_AGE_SEC,
} from "@/features/auth/shared/two-factor/twoFactorPolicy.ts";
import { pathEndsWith } from "@/features/auth/shared/utils/authUtils.ts";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";

export type TwoFactorChallengeCtx = GenericEndpointContext;

export function isOAuthCallbackPath(path: string | undefined): boolean {
  if (!path) return false;
  return path === "/callback" || path.startsWith("/callback/");
}

function isPasswordlessSignInPath(path: string | undefined): boolean {
  return (
    pathEndsWith(path, "/passkey/verify-authentication") ||
    pathEndsWith(path, "/sign-in/email-otp") ||
    isOAuthCallbackPath(path)
  );
}

/** Change-email verification re-sets the session, so treat it as a sign-in. */
export function isEmailVerifySignInPath(path: string | undefined): boolean {
  return pathEndsWith(path, "/verify-email");
}

export function isFirstFactorSignInPath(path: string | undefined): boolean {
  return (
    isPasswordlessSignInPath(path) ||
    isEmailVerifySignInPath(path) ||
    pathEndsWith(path, "/sign-in/email") ||
    pathEndsWith(path, "/sign-in/username") ||
    pathEndsWith(path, "/sign-in/phone-number")
  );
}

export function isTwoFactorVerifyPath(path: string | undefined): boolean {
  return (
    pathEndsWith(path, "/two-factor/verify-totp") ||
    pathEndsWith(path, "/two-factor/verify-backup-code") ||
    pathEndsWith(path, "/two-factor/verify-otp")
  );
}

/** Exempt paths: verify (complete/enroll 2FA) and manage (rotate under fresh/sudo gates). */
export function isTwoFactorChallengeExemptPath(
  path: string | undefined,
): boolean {
  return isTwoFactorVerifyPath(path) || isTwoFactorManagePath(path);
}

/** Enable/manage paths gated by fresh session or sudo. */
export function isTwoFactorManagePath(path: string | undefined): boolean {
  return (
    pathEndsWith(path, "/two-factor/enable") ||
    pathEndsWith(path, "/two-factor/disable") ||
    pathEndsWith(path, "/two-factor/get-totp-uri") ||
    pathEndsWith(path, "/two-factor/generate-backup-codes")
  );
}

export function sudoPasswordFromBody(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  if (!("password" in body)) return null;
  const password = (body as { password?: unknown }).password;
  return typeof password === "string" && password.length > 0 ? password : null;
}

/** Within freshAge (0 = disabled). */
export function isSessionFresh(
  createdAt: Date | string | number,
  freshAgeSec: number,
  now: number = Date.now(),
): boolean {
  if (freshAgeSec === 0) return true;
  return now - new Date(createdAt).getTime() < freshAgeSec * 1000;
}

export function passkeyIdFromBody(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  if (!("response" in body)) return undefined;
  const response = (body as { response?: unknown }).response;
  if (!response || typeof response !== "object") return undefined;
  if (!("id" in response)) return undefined;
  const id = (response as { id?: unknown }).id;
  return typeof id === "string" && id.length > 0 ? id : undefined;
}

export async function revokeTrustDevices(
  userId: string,
  client: DbOrTx = db,
  opts?:
    | {
        exceptIdentifiers?: readonly string[];
        /** Reset hook passes true: a failed revoke must block the reset. */
        throwOnError?: boolean | undefined;
      }
    | undefined,
): Promise<void> {
  try {
    const except = new Set(opts?.exceptIdentifiers ?? []);
    const rows = await client
      .select({ identifier: Verification.identifier })
      .from(Verification)
      .where(eq(Verification.value, userId));
    // Never sweep excepted rows (e.g. the in-flight reset-password token
    // the caller is about to consume — deleting it breaks the reset).
    const revoked = rows.filter((row) => !except.has(row.identifier));
    if (revoked.length > 0) {
      await client.delete(Verification).where(
        and(
          eq(Verification.value, userId),
          inArray(
            Verification.identifier,
            revoked.map((row) => row.identifier),
          ),
        ),
      );
    }
    const cache = secondaryStorage;
    if (cache) {
      await Promise.all(
        revoked.map((row) => cache.delete(`verification:${row.identifier}`)),
      );
    }
  } catch (error) {
    console.error("Failed to revoke user verification grants:", error);
    if (opts?.throwOnError) throw error;
  }
}

/** Validates + rotates the trust-device cookie; true = skip 2FA. */
export async function tryConsumeTrustDevice(
  ctx: TwoFactorChallengeCtx,
  userId: string,
  trustDeviceMaxAgeSec: number = TRUST_DEVICE_MAX_AGE_SEC,
): Promise<boolean> {
  const trustDeviceCookieAttrs = ctx.context.createAuthCookie(
    TRUST_DEVICE_COOKIE_NAME,
    { maxAge: trustDeviceMaxAgeSec },
  );
  const trustDeviceCookie = await ctx.getSignedCookie(
    trustDeviceCookieAttrs.name,
    ctx.context.secret,
  );
  if (!trustDeviceCookie) return false;

  const parsed = parseTrustCookie(trustDeviceCookie);
  if (!parsed) {
    expireCookie(ctx, trustDeviceCookieAttrs);
    return false;
  }
  const { token, trustIdentifier } = parsed;

  const expected = await signTrustToken(
    ctx.context.secret,
    userId,
    trustIdentifier,
  );
  if (!secureEqual(token, expected)) {
    expireCookie(ctx, trustDeviceCookieAttrs);
    return false;
  }

  // Atomic consume: concurrent requests cannot both pass.
  const verificationRecord =
    await ctx.context.internalAdapter.consumeVerificationValue(trustIdentifier);
  if (!verificationRecord || verificationRecord.value !== userId) {
    // Already consumed (a concurrent request won and rotated the shared
    // cookie): leave the cookie alone so the winner's fresh value survives.
    return false;
  }
  const newTrustIdentifier = `trust-device:${generateRandomString(32)}`;
  const newToken = await signTrustToken(
    ctx.context.secret,
    userId,
    newTrustIdentifier,
  );
  await ctx.context.internalAdapter.createVerificationValue({
    value: userId,
    identifier: newTrustIdentifier,
    expiresAt: new Date(Date.now() + trustDeviceMaxAgeSec * 1000),
  });
  const newTrustDeviceCookie = ctx.context.createAuthCookie(
    TRUST_DEVICE_COOKIE_NAME,
    { maxAge: trustDeviceMaxAgeSec },
  );
  await ctx.setSignedCookie(
    newTrustDeviceCookie.name,
    `${newToken}!${newTrustIdentifier}`,
    ctx.context.secret,
    trustDeviceCookieAttrs.attributes,
  );
  return true;
}

/** Delete the pre-2FA session, then mint the challenge + attempts. */
export async function mintTwoFactorChallenge(
  ctx: TwoFactorChallengeCtx,
  args: {
    userId: string;
    sessionToken: string;
    challengeMaxAgeSec?: number | undefined;
  },
): Promise<string> {
  const maxAge = args.challengeMaxAgeSec ?? TWO_FACTOR_MAX_AGE_SEC;
  deleteSessionCookie(ctx, true);
  try {
    await ctx.context.internalAdapter.deleteSession(args.sessionToken);
  } catch (error) {
    // Fail loudly: the pre-2FA session must not outlive this point.
    console.error("[two-factor] failed to delete pre-2FA session", {
      userId: args.userId,
      error,
    });
    throw error;
  }
  ctx.context.setNewSession(null);

  const twoFactorCookie = ctx.context.createAuthCookie(TWO_FACTOR_COOKIE_NAME, {
    maxAge,
  });
  const identifier = `2fa-${generateRandomString(20)}`;
  const expiresAt = new Date(Date.now() + maxAge * 1000);
  await ctx.context.internalAdapter.createVerificationValue({
    value: args.userId,
    identifier,
    expiresAt,
  });
  // better-auth consumes this row to enforce the attempt cap.
  await ctx.context.internalAdapter.createVerificationValue({
    value: "0",
    identifier: `2fa-attempts-${identifier}`,
    expiresAt,
  });
  await ctx.setSignedCookie(
    twoFactorCookie.name,
    identifier,
    ctx.context.secret,
    twoFactorCookie.attributes,
  );
  return identifier;
}

export async function resolveTotpMethods(
  ctx: TwoFactorChallengeCtx,
  userId: string,
): Promise<string[]> {
  const methods: string[] = [];
  const userTotpSecret = await ctx.context.adapter.findOne({
    model: "twoFactor",
    where: [{ field: "userId", value: userId }],
  });
  if (
    userTotpSecret &&
    (userTotpSecret as { verified?: boolean | undefined }).verified !== false
  ) {
    methods.push("totp");
  }
  return methods;
}

function signTrustToken(
  secret: string,
  userId: string,
  identifier: string,
): Promise<string> {
  return createHMAC("SHA-256", "base64urlnopad").sign(
    secret,
    `${userId}!${identifier}`,
  );
}

// TOTP replay guard: BA accepts ±1 window and records nothing, so used
// codes are recorded here as HMACs (per-user key, else per-window), 150s.

const TOTP_WINDOW_SEC = 30;
const TOTP_REPLAY_TTL_SEC = 150;
/** Pre-verification claim TTL: short pending window, extended to the full
 * replay TTL only on confirmed consumption, so BA failures burn codes briefly. */
// Pending claim must outlive BA's ±1-step acceptance window (~90s):
// a shorter TTL lets an expired claim be overwritten and replayed.
const TOTP_PENDING_TTL_SEC = 90;

function totpWindow(now: number = Date.now()): number {
  return Math.floor(now / 1000 / TOTP_WINDOW_SEC);
}

async function totpReplayId(secret: string, material: string): Promise<string> {
  return createHMAC("SHA-256", "hex").sign(secret, `totp-replay:${material}`);
}

export function totpCodeFromBody(body: unknown): string | null {
  if (!body || typeof body !== "object" || !("code" in body)) return null;
  const code = (body as { code?: unknown }).code;
  return typeof code === "string" && /^\d{6}$/.test(code) ? code : null;
}

/** Atomically claim a code before BA verifies it; false = already consumed,
 * so parallel replays cannot both pass. */
export async function claimTotpCode(
  secret: string,
  userId: string | null,
  code: string,
): Promise<boolean> {
  const expiresAt = new Date(Date.now() + TOTP_PENDING_TTL_SEC * 1000);
  // Per-user material (no window component; the 150s TTL outlives BA's
  // ±1-step acceptance) whenever identity is known — a global window
  // claim lets one user's submission burn another's identical code.
  const materials = [
    userId ? `u:${userId}:${code}` : `w:${totpWindow()}:${code}`,
  ];
  for (const material of materials) {
    const hashedId = await totpReplayId(secret, material);
    const inserted = await db
      .insert(Verification)
      .values({
        identifier: verificationId("totpReplay", hashedId),
        value: "1",
        expiresAt,
      })
      .onConflictDoNothing({
        target: Verification.identifier,
        where: APP_VERIFICATION_PREDICATE,
      })
      .returning({ id: Verification.id });
    if (inserted.length === 0) {
      const existing = await readVerification(db, "totpReplay", hashedId);
      if (existing && existing.expiresAt > new Date()) return false;
      await putVerification(db, {
        namespace: "totpReplay",
        id: hashedId,
        value: "1",
        expiresAt,
      });
    }
  }
  return true;
}

/** Records a successful verification under the per-user identity. */
export async function recordTotpCodeConsumed(
  secret: string,
  userId: string,
  code: string,
): Promise<void> {
  const expiresAt = new Date(Date.now() + TOTP_REPLAY_TTL_SEC * 1000);
  await putVerification(db, {
    namespace: "totpReplay",
    id: await totpReplayId(secret, `u:${userId}:${code}`),
    value: "1",
    expiresAt,
  });
}

/** User behind the signed 2FA challenge cookie (sign-in flow has no
 * session at verify time, so the claim needs this to bind per-user). */
export async function resolveTwoFactorChallengeUserId(
  ctx: TwoFactorChallengeCtx,
): Promise<string | null> {
  try {
    const twoFactorCookie = ctx.context.createAuthCookie(
      TWO_FACTOR_COOKIE_NAME,
      { maxAge: TWO_FACTOR_MAX_AGE_SEC },
    );
    const identifier = await ctx.getSignedCookie(
      twoFactorCookie.name,
      ctx.context.secret,
    );
    if (!identifier) return null;
    // BA persists identifiers hashed (storeIdentifier.hash), so the
    // stored row key is the digest of the cookie identifier, never raw.
    const row = await db.query.Verification.findFirst({
      columns: { value: true, expiresAt: true },
      where: { identifier: digestIdentifier(identifier) },
    });
    if (!row || row.expiresAt <= new Date()) return null;
    return row.value;
  } catch (error) {
    // Distinct from a genuinely absent/expired challenge: an outage here
    // must not masquerade as expiry in gate errors.
    console.error("[two-factor] challenge user resolution failed", error);
    return null;
  }
}

function parseTrustCookie(
  raw: string | null | undefined,
): { token: string; trustIdentifier: string } | null {
  if (!raw) return null;
  const [token, trustIdentifier] = raw.split("!");
  if (!token || !trustIdentifier) return null;
  return { token, trustIdentifier };
}
