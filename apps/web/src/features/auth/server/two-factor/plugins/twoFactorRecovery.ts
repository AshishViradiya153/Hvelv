import "server-only";

import { waitUntil } from "@vercel/functions";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { expireCookie } from "better-auth/cookies";
import * as z from "zod";

import { and, db, deleteVerification, eq, gt, verificationId } from "@hvelv/db";
import {
  twoFactor as twoFactorTable,
  User,
  Verification,
} from "@hvelv/db/schema";

import { notifyAccountSecurityEvent } from "@/features/auth/server/two-factor/plugins/securityNotify.ts";
import {
  resolveTwoFactorChallengeUserId,
  revokeTrustDevices,
} from "@/features/auth/server/two-factor/plugins/twoFactorChallenge.ts";
import {
  hashRecoveryCode,
  normalizeRecoveryCode,
} from "@/features/auth/shared/two-factor/recoveryCode.ts";
import {
  TWO_FACTOR_COOKIE_NAME,
  TWO_FACTOR_MAX_AGE_SEC,
} from "@/features/auth/shared/two-factor/twoFactorPolicy.ts";

/** POST /two-factor/recover: challenge-cookie bound; resets 2FA, revokes sessions, issues none. */
export function twoFactorRecovery(): BetterAuthPlugin {
  return {
    id: "hvelv-two-factor-recovery",
    endpoints: {
      recoverTwoFactor: createAuthEndpoint(
        "/two-factor/recover",
        {
          method: "POST",
          body: z.object({
            code: z.string().min(1).max(64),
          }),
        },
        async (ctx) => {
          const userId = await resolveTwoFactorChallengeUserId(ctx);
          if (!userId) {
            throw new APIError("UNAUTHORIZED", {
              message: "Verification session expired. Sign in again.",
              code: "TOTP_CHALLENGE_EXPIRED",
            });
          }

          const invalid = () =>
            new APIError("UNAUTHORIZED", {
              message: "Invalid recovery code.",
              code: "INVALID_RECOVERY_CODE",
            });

          const normalized = normalizeRecoveryCode(ctx.body.code);
          if (normalized.length !== 20) throw invalid();

          const hashed = await hashRecoveryCode(ctx.context.secret, normalized);
          const identifier = verificationId("twoFactorRecovery", hashed);
          // Consume only the caller's own live code in one statement: a
          // code that belongs to another user (or is expired) must not be
          // burned by this attempt.
          const consumed = await db
            .delete(Verification)
            .where(
              and(
                eq(Verification.identifier, identifier),
                eq(Verification.value, userId),
                gt(Verification.expiresAt, new Date()),
              ),
            )
            .returning({ id: Verification.id });
          if (consumed.length === 0) throw invalid();

          await db.transaction(async (tx) => {
            await tx
              .delete(twoFactorTable)
              .where(eq(twoFactorTable.userId, userId));
            await tx
              .update(User)
              .set({ twoFactorEnabled: false })
              .where(eq(User.id, userId));
          });

          await revokeTrustDevices(userId);
          await ctx.context.internalAdapter.deleteUserSessions(userId);
          await deleteVerification(db, "pendingPasskeyLogin", userId);
          await deleteVerification(db, "twoFactorEnrollment", userId);

          const twoFactorCookie = ctx.context.createAuthCookie(
            TWO_FACTOR_COOKIE_NAME,
            { maxAge: TWO_FACTOR_MAX_AGE_SEC },
          );
          const challengeId = await ctx.getSignedCookie(
            twoFactorCookie.name,
            ctx.context.secret,
          );
          if (challengeId) {
            await ctx.context.internalAdapter.deleteVerificationByIdentifier(
              challengeId,
            );
            await ctx.context.internalAdapter.deleteVerificationByIdentifier(
              `2fa-attempts-${challengeId}`,
            );
          }
          expireCookie(ctx, twoFactorCookie);

          waitUntil(
            notifyAccountSecurityEvent({
              userId,
              bodyKey: "twoFactorResetByRecovery",
              dedupeKey: `security:2fa:recovery-reset:${userId}:${Date.now()}`,
            }),
          );

          return ctx.json({ success: true as const });
        },
      ),
    },
  };
}
