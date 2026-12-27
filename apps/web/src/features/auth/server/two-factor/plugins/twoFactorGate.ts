import "server-only";

import { waitUntil } from "@vercel/functions";
import type { BetterAuthPlugin, GenericEndpointContext } from "better-auth";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";

import {
  db,
  deleteVerification,
  digestIdentifier,
  eq,
  putVerification,
  readVerification,
} from "@hvelv/db";
import { Passkey, twoFactor } from "@hvelv/db/schema";

import { notifyAccountSecurityEvent } from "@/features/auth/server/two-factor/plugins/securityNotify.ts";
import {
  claimTotpCode,
  isEmailVerifySignInPath,
  isFirstFactorSignInPath,
  isOAuthCallbackPath,
  isSessionFresh,
  isTwoFactorChallengeExemptPath,
  isTwoFactorManagePath,
  isTwoFactorVerifyPath,
  mintTwoFactorChallenge,
  passkeyIdFromBody,
  recordTotpCodeConsumed,
  resolveTotpMethods,
  resolveTwoFactorChallengeUserId,
  revokeTrustDevices,
  sudoPasswordFromBody,
  totpCodeFromBody,
  tryConsumeTrustDevice,
} from "@/features/auth/server/two-factor/plugins/twoFactorChallenge";
import { buildTwoFactorUrl } from "@/features/auth/shared/core/authRoutes.ts";
import {
  getTrustedAppOrigin,
  safeRedirectPath,
} from "@/features/auth/shared/flows/safeRedirect.ts";
import { normalizeBackupCode } from "@/features/auth/shared/two-factor/backupCode.ts";
import {
  ENROLLMENT_MAX_AGE_SEC,
  TRUST_DEVICE_MAX_AGE_SEC,
  TWO_FACTOR_MAX_AGE_SEC,
} from "@/features/auth/shared/two-factor/twoFactorPolicy.ts";
import { pathEndsWith } from "@/features/auth/shared/utils/authUtils.ts";
import { accountRoutes } from "@/lib/utils/routes/accountRoutes";

type AuthMiddlewareContext = GenericEndpointContext;

async function stampPasskeyLastUsed(
  credentialId: string | undefined,
): Promise<void> {
  if (!credentialId) return;
  try {
    await db
      .update(Passkey)
      .set({ lastUsedAt: new Date() })
      .where(eq(Passkey.credentialID, credentialId));
  } catch (err) {
    console.error("Failed to update passkey lastUsedAt:", err);
  }
}

function returnToFromOAuthRedirect(returned: unknown): string | undefined {
  if (!returned || typeof returned !== "object") return undefined;
  const headers =
    "headers" in returned
      ? (returned as { headers?: Headers | null | undefined }).headers
      : null;
  const location = headers?.get("location") ?? headers?.get("Location");
  if (!location) return undefined;
  try {
    if (location.startsWith("/")) {
      return safeRedirectPath(location) ?? undefined;
    }
    const url = new URL(location);
    return safeRedirectPath(`${url.pathname}${url.search}`) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Sudo mode: verify the supplied password against the credential hash
 * here (fail closed) instead of trusting downstream handlers to check it. */
async function verifySudoPassword(
  ctx: AuthMiddlewareContext,
  userId: string,
  sudoPassword: string,
): Promise<boolean> {
  try {
    const credentialAccount =
      await ctx.context.internalAdapter.findCredentialAccount(userId);
    const hash = credentialAccount?.password;
    if (!hash) return false;
    return await ctx.context.password.verify({
      hash,
      password: sudoPassword,
    });
  } catch {
    return false;
  }
}

async function requireFreshSession(
  ctx: AuthMiddlewareContext,
  message: string,
  options: { allowSudoPassword?: boolean | undefined } = {},
): Promise<{ userId: string }> {
  const session = await getSessionFromCtx(ctx);
  if (!session?.session) {
    throw APIError.from("UNAUTHORIZED", {
      message: "Unauthorized",
      code: "UNAUTHORIZED",
    });
  }

  const userId = session.user.id;
  const freshAgeSec = ctx.context.sessionConfig.freshAge;
  if (isSessionFresh(session.session.createdAt, freshAgeSec)) {
    return { userId };
  }

  if (options.allowSudoPassword) {
    const sudoPassword = sudoPasswordFromBody(ctx.body);
    if (sudoPassword && (await verifySudoPassword(ctx, userId, sudoPassword))) {
      return { userId };
    }
  }

  throw APIError.from("FORBIDDEN", {
    message,
    code: "SESSION_NOT_FRESH",
  });
}

/** Any authenticated session (no credential is persisted here). */
async function requireAnySession(
  ctx: AuthMiddlewareContext,
): Promise<{ userId: string }> {
  const session = await getSessionFromCtx(ctx);
  if (!session?.session) {
    throw APIError.from("UNAUTHORIZED", {
      message: "Unauthorized",
      code: "UNAUTHORIZED",
    });
  }
  return { userId: session.user.id };
}

/** First-factor → 2FA gate; the stock BA matcher is patched off. */
export function twoFactorGate(): BetterAuthPlugin {
  return {
    id: "hvelv-two-factor-gate",
    hooks: {
      before: [
        {
          // Anonymous token reset has no session for the after-hook below
          // to resolve; map token→user here (BA consumes the verification
          // row during reset) and revoke trust devices fail-closed.
          matcher(ctx) {
            return pathEndsWith(ctx.path, "/reset-password");
          },
          handler: createAuthMiddleware(async (ctx) => {
            const body = ctx.body as { token?: unknown } | undefined;
            const query = ctx.query as { token?: unknown } | undefined;
            // Truthy chain: an empty-string body token must not short-circuit
            // the query token (BA falls through via `body.token || query.token`).
            const token =
              (typeof body?.token === "string" && body.token) ||
              (typeof query?.token === "string" && query.token) ||
              null;
            if (!token) return;
            const verification =
              await ctx.context.internalAdapter.findVerificationValue(
                `reset-password:${token}`,
              );
            if (!verification || new Date(verification.expiresAt) < new Date())
              return;
            // Except the in-flight reset row: BA consumes it during the
            // reset handler below; sweeping it here breaks every reset.
            // Fail-closed: a revoke failure blocks the reset (retryable).
            await revokeTrustDevices(verification.value, db, {
              exceptIdentifiers: [digestIdentifier(`reset-password:${token}`)],
              throwOnError: true,
            });
          }),
        },
        {
          matcher(ctx) {
            return (
              pathEndsWith(ctx.path, "/passkey/delete-passkey") ||
              pathEndsWith(ctx.path, "/passkey/update-passkey") ||
              // Registration extends credential lifetime beyond any single
              // session: stolen stale cookies must step up first too.
              pathEndsWith(ctx.path, "/passkey/generate-register-options") ||
              pathEndsWith(ctx.path, "/passkey/verify-registration")
            );
          },
          handler: createAuthMiddleware(async (ctx) => {
            // Persisting a credential steps up; options/rename do not.
            const { userId } =
              pathEndsWith(ctx.path, "/passkey/verify-registration") ||
              pathEndsWith(ctx.path, "/passkey/delete-passkey")
                ? await requireFreshSession(
                    ctx,
                    "Sign in again to manage passkeys.",
                    { allowSudoPassword: true },
                  )
                : await requireAnySession(ctx);

            if (!pathEndsWith(ctx.path, "/passkey/delete-passkey")) {
              return;
            }

            const body: unknown = ctx.body;
            const passkeyId =
              typeof body === "object" &&
              body !== null &&
              "id" in body &&
              typeof body.id === "string"
                ? body.id
                : null;
            if (!passkeyId) return;

            const userPasskeys = await ctx.context.adapter.findMany({
              model: "passkey",
              where: [{ field: "userId", value: userId }],
            });

            if (!Array.isArray(userPasskeys) || userPasskeys.length !== 1) {
              return;
            }

            const only = userPasskeys[0] as
              { id?: string | undefined } | undefined;
            if (!only || only.id !== passkeyId) return;

            const accounts =
              await ctx.context.internalAdapter.findAccounts(userId);
            // Block only when this passkey is the sole sign-in method.
            const hasOtherSignIn = accounts.some((account) => {
              if (account.providerId === "credential") {
                return (
                  typeof account.password === "string" &&
                  account.password.length > 0
                );
              }
              return true; // OAuth / linked provider
            });

            if (!hasOtherSignIn) {
              throw APIError.from("BAD_REQUEST", {
                message: "Add another sign-in method first.",
                code: "LAST_PASSKEY",
              });
            }
          }),
        },
        {
          matcher(ctx) {
            return pathEndsWith(ctx.path, "/two-factor/verify-backup-code");
          },
          handler: createAuthMiddleware(async (ctx) => {
            const body = ctx.body as { code?: unknown } | null;
            if (body && typeof body.code === "string") {
              body.code = normalizeBackupCode(body.code);
            }
          }),
        },
        {
          matcher(ctx) {
            return pathEndsWith(ctx.path, "/two-factor/verify-totp");
          },
          handler: createAuthMiddleware(async (ctx) => {
            // Replay guard: a consumed code never verifies twice, even
            // inside BA's ±1-step acceptance window.
            const code = totpCodeFromBody(ctx.body);
            if (!code) return;
            const session = await getSessionFromCtx(ctx).catch(() => null);
            // Sign-in challenge flow deleted the session at mint; bind
            // the claim to the challenge row's user instead.
            const claimUserId =
              session?.user.id ?? (await resolveTwoFactorChallengeUserId(ctx));
            if (!claimUserId) {
              // No bindable identity: BA will reject anyway — never fall
              // back to a global window claim anyone could burn.
              throw APIError.from("UNAUTHORIZED", {
                message: "Verification session expired. Sign in again.",
                code: "TOTP_CHALLENGE_EXPIRED",
              });
            }
            // Enrollment verify (unverified row) must present a live lease;
            // sign-in verify (verified row) skips this gate.
            const enrollmentRows = await db
              .select({ verified: twoFactor.verified })
              .from(twoFactor)
              .where(eq(twoFactor.userId, claimUserId))
              .limit(1);
            if (enrollmentRows[0] && !enrollmentRows[0].verified) {
              const lease = await readVerification(
                db,
                "twoFactorEnrollment",
                claimUserId,
              );
              if (!lease || lease.expiresAt <= new Date()) {
                throw APIError.from("UNAUTHORIZED", {
                  message: "Enrollment expired. Start setup again.",
                  code: "TOTP_CHALLENGE_EXPIRED",
                });
              }
            }
            if (!(await claimTotpCode(ctx.context.secret, claimUserId, code))) {
              throw APIError.from("UNAUTHORIZED", {
                message:
                  "This code has already been used. Wait for a new code.",
                code: "TOTP_CODE_REUSED",
              });
            }
          }),
        },
        {
          matcher(ctx) {
            return isTwoFactorManagePath(ctx.path);
          },
          handler: createAuthMiddleware(async (ctx) => {
            // Sudo password satisfies freshness; passwordless keeps time rule.
            await requireFreshSession(ctx, "Sign in again to manage 2FA.", {
              allowSudoPassword: true,
            });
          }),
        },
        {
          matcher(ctx) {
            return (
              pathEndsWith(ctx.path, "/change-email") ||
              pathEndsWith(ctx.path, "/email-otp/change-email")
            );
          },
          handler: createAuthMiddleware(async (ctx) => {
            const { userId } = await requireFreshSession(
              ctx,
              "Sign in again to change your email.",
            );
            // Fail closed like password reset: old trust grants must die.
            await revokeTrustDevices(userId, db, { throwOnError: true });
          }),
        },
      ],
      after: [
        {
          // Inverted gate: challenge any new 2FA session unless exempt.
          matcher(ctx) {
            return !isTwoFactorChallengeExemptPath(ctx.path);
          },
          handler: createAuthMiddleware(async (ctx) => {
            const data = ctx.context.newSession;
            if (!data) return;

            // Same-token re-set is NOT a new login (org switch, get-session
            // refresh, profile update re-set the existing session cookie):
            // challenging here would delete the live session mid-request.
            const existingSession = await getSessionFromCtx(ctx);
            if (
              existingSession?.session.token === data.session.token &&
              !isFirstFactorSignInPath(ctx.path)
            ) {
              return;
            }

            const isPasskeyAuth = pathEndsWith(
              ctx.path,
              "/passkey/verify-authentication",
            );
            const isOAuth = isOAuthCallbackPath(ctx.path);
            const credentialId = isPasskeyAuth
              ? passkeyIdFromBody(ctx.body)
              : undefined;

            if (!data.user["twoFactorEnabled"]) {
              if (isPasskeyAuth) await stampPasskeyLastUsed(credentialId);
              return;
            }

            if (
              await tryConsumeTrustDevice(
                ctx,
                data.user.id,
                TRUST_DEVICE_MAX_AGE_SEC,
              )
            ) {
              if (isPasskeyAuth) await stampPasskeyLastUsed(credentialId);
              return;
            }

            const challengeExpiresAt = new Date(
              Date.now() + TWO_FACTOR_MAX_AGE_SEC * 1000,
            );

            await mintTwoFactorChallenge(ctx, {
              userId: data.user.id,
              sessionToken: data.session.token,
              challengeMaxAgeSec: TWO_FACTOR_MAX_AGE_SEC,
            });

            if (isPasskeyAuth && credentialId) {
              await putVerification(db, {
                namespace: "pendingPasskeyLogin",
                id: data.user.id,
                value: credentialId,
                expiresAt: challengeExpiresAt,
              });
            }

            const twoFactorMethods = await resolveTotpMethods(
              ctx,
              data.user.id,
            );

            // Both end in a browser redirect, so the challenge is one too.
            if (isOAuth || isEmailVerifySignInPath(ctx.path)) {
              const returnTo = returnToFromOAuthRedirect(ctx.context.returned);
              const twoFactorPath = buildTwoFactorUrl({ returnTo });
              throw ctx.redirect(`${getTrustedAppOrigin()}${twoFactorPath}`);
            }

            return ctx.json({
              twoFactorRedirect: true,
              twoFactorMethods,
            });
          }),
        },
        {
          matcher(ctx) {
            return isTwoFactorVerifyPath(ctx.path);
          },
          handler: createAuthMiddleware(async (ctx) => {
            const data = ctx.context.newSession;
            if (!data?.user.id) return;

            const enrollmentLease = await readVerification(
              db,
              "twoFactorEnrollment",
              data.user.id,
            );
            await deleteVerification(db, "twoFactorEnrollment", data.user.id);
            if (enrollmentLease && enrollmentLease.expiresAt > new Date()) {
              waitUntil(
                notifyAccountSecurityEvent({
                  userId: data.user.id,
                  bodyKey: "twoFactorEnabled",
                  dedupeKey: `security:2fa:enabled:${data.user.id}:${enrollmentLease.expiresAt.getTime()}`,
                }),
              );
            }

            // Record the consumed code so it cannot replay (see the
            // before-hook guard on verify-totp).
            const totpCode = totpCodeFromBody(ctx.body);
            if (totpCode) {
              await recordTotpCodeConsumed(
                ctx.context.secret,
                data.user.id,
                totpCode,
              );
            }

            const pending = await readVerification(
              db,
              "pendingPasskeyLogin",
              data.user.id,
            );
            if (!pending) return;
            if (pending.expiresAt < new Date()) {
              await deleteVerification(db, "pendingPasskeyLogin", data.user.id);
              return;
            }

            await stampPasskeyLastUsed(pending.value);
            await deleteVerification(db, "pendingPasskeyLogin", data.user.id);
          }),
        },
        {
          matcher(ctx) {
            return pathEndsWith(ctx.path, "/two-factor/enable");
          },
          handler: createAuthMiddleware(async (ctx) => {
            const session = await getSessionFromCtx(ctx);
            const userId = session?.user.id;
            if (!userId) return;

            // A grant must not survive re-enrollment.
            await revokeTrustDevices(userId);
            await putVerification(db, {
              namespace: "twoFactorEnrollment",
              id: userId,
              value: "1",
              expiresAt: new Date(Date.now() + ENROLLMENT_MAX_AGE_SEC * 1000),
            });
          }),
        },
        {
          matcher(ctx) {
            return pathEndsWith(ctx.path, "/two-factor/disable");
          },
          handler: createAuthMiddleware(async (ctx) => {
            const session = await getSessionFromCtx(ctx);
            const userId = session?.user.id ?? ctx.context.newSession?.user.id;
            if (!userId) return;

            // Every device grant must die with 2FA.
            await revokeTrustDevices(userId);
            waitUntil(
              notifyAccountSecurityEvent({
                userId,
                bodyKey: "twoFactorDisabled",
                dedupeKey: `security:2fa:disabled:${userId}:${Date.now()}`,
              }),
            );
          }),
        },
        {
          matcher(ctx) {
            return pathEndsWith(ctx.path, "/two-factor/generate-backup-codes");
          },
          handler: createAuthMiddleware(async (ctx) => {
            const session = await getSessionFromCtx(ctx).catch(() => null);
            const userId = session?.user.id;
            if (!userId) return;
            waitUntil(
              notifyAccountSecurityEvent({
                userId,
                bodyKey: "twoFactorBackupCodesRegenerated",
                dedupeKey: `security:2fa:backup-codes:${userId}:${Date.now()}`,
              }),
            );
          }),
        },
        {
          matcher(ctx) {
            return pathEndsWith(ctx.path, "/passkey/delete-passkey");
          },
          handler: createAuthMiddleware(async (ctx) => {
            const session = await getSessionFromCtx(ctx).catch(() => null);
            const userId = session?.user.id;
            if (!userId) return;
            const body = ctx.body as { id?: unknown } | null;
            if (!body || typeof body.id !== "string") return;
            // Row present = delete failed; day dedupe bounds fake ids.
            const remaining = await db.query.Passkey.findFirst({
              columns: { id: true },
              where: { id: body.id, userId },
            });
            if (remaining) return;
            waitUntil(
              notifyAccountSecurityEvent({
                userId,
                bodyKey: "passkeyRemoved",
                deepLink: accountRoutes.passkeys,
                dedupeKey: `security:passkey:removed:${userId}:${new Date().toISOString().slice(0, 10)}`,
              }),
            );
          }),
        },
        {
          matcher(ctx) {
            return pathEndsWith(ctx.path, "/reset-password");
          },
          handler: createAuthMiddleware(async (ctx) => {
            const userId =
              ctx.context.newSession?.user.id ??
              ctx.context.session?.user.id ??
              (await getSessionFromCtx(ctx))?.user.id;
            if (!userId) return;

            await revokeTrustDevices(userId);
          }),
        },
      ],
    },
  };
}
