"use server";

import { headers } from "next/headers";
import { APIError } from "better-auth/api";

import { db, digestIdentifier, eq } from "@hvelv/db";
import { Verification } from "@hvelv/db/schema";

import { auth } from "@/features/auth/server/core/auth";
import {
  withActionAuth,
  type ActionContext,
  type ActionOutcome,
} from "@/features/auth/server/flows/actionMiddleware";
import {
  clearResetCookie,
  readResetCookie,
  writeResetCookie,
} from "@/features/auth/server/password/passwordResetCookie";
import { clearSessionAuthCookies } from "@/features/auth/server/session/cookies/clearSessionCookies";
import { isTrustedRequestOrigin } from "@/features/auth/server/session/origins";
import { revokeTrustDevices } from "@/features/auth/server/two-factor/plugins/twoFactorChallenge";
import { trustedResetVerifyUrl } from "@/features/auth/shared/core/authRoutes";
import { safeRedirectPath } from "@/features/auth/shared/flows/safeRedirect";
import { isValidResetToken } from "@/features/auth/shared/password/passwordResetToken";
import { accountRoutes } from "@/lib/utils/routes/accountRoutes";

export type ResetSessionMeta = {
  hasToken: boolean;
  afterPasswordReset?: string | undefined;
};

function hasTrustedOrigin(requestHeaders: Headers): boolean {
  return isTrustedRequestOrigin(
    requestHeaders.get("origin"),
    requestHeaders.get("referer"),
  );
}

/** Only a dead token makes the reset session unusable. */
const INVALID_RESET_TOKEN_CODES = new Set([
  "INVALID_TOKEN",
  "TOKEN_EXPIRED",
  "EXPIRED_TOKEN",
]);

function resetErrorCode(error: APIError): string | null {
  const code = (error.body as { code?: unknown } | undefined)?.code;
  return typeof code === "string" ? code : null;
}

/** Capture a reset token from the email link into an HttpOnly cookie. */
export async function captureResetSession(input: {
  token: string;
  afterPasswordReset?: string | undefined;
}): Promise<ActionOutcome<ResetSessionMeta>> {
  const requestHeaders = await headers();
  if (!hasTrustedOrigin(requestHeaders)) {
    return { success: false, error: "Invalid request origin" };
  }

  if (!isValidResetToken(input.token)) {
    return { success: false, error: "Invalid or expired reset link" };
  }

  const afterPasswordReset = input.afterPasswordReset
    ? (safeRedirectPath(input.afterPasswordReset) ?? undefined)
    : undefined;

  const wrote = await writeResetCookie({
    token: input.token,
    afterPasswordReset,
  });
  if (!wrote) {
    return { success: false, error: "Invalid or expired reset link" };
  }

  return {
    success: true,
    data: {
      hasToken: true,
      afterPasswordReset,
    },
  };
}

/** Public metadata only - never returns the raw token to the client. */
export async function getResetSessionMeta(): Promise<ResetSessionMeta> {
  const session = await readResetCookie();
  if (!session) return { hasToken: false };
  return {
    hasToken: true,
    afterPasswordReset: session.afterPasswordReset,
  };
}

export async function clearResetTokenSession(): Promise<void> {
  await clearResetCookie();
}

/** Better Auth stores the reset row as `reset-password:<token>` -> value = userId. */
async function resolveResetUserId(token: string): Promise<string | null> {
  const rows = await db
    .select({ value: Verification.value })
    .from(Verification)
    .where(
      eq(Verification.identifier, digestIdentifier(`reset-password:${token}`)),
    )
    .limit(1);
  return rows.at(0)?.value ?? null;
}

/** Completes reset using the HttpOnly cookie token (never read by client JS). */
export async function completePasswordReset(input: {
  newPassword: string;
}): Promise<ActionOutcome<{ success: boolean }>> {
  const requestHeaders = await headers();
  if (!hasTrustedOrigin(requestHeaders)) {
    return { success: false, error: "Invalid request origin" };
  }

  const session = await readResetCookie();
  if (!session) {
    return {
      success: false,
      code: "invalid_reset_token",
      error: "This reset link is invalid or expired",
    };
  }

  const resetUserId = await resolveResetUserId(session.token);

  try {
    await auth.api.resetPassword({
      body: {
        newPassword: input.newPassword,
        token: session.token,
      },
      headers: requestHeaders,
    });
    await clearResetCookie();
    await clearSessionAuthCookies();
    if (resetUserId) {
      await revokeTrustDevices(resetUserId).catch((error: unknown) => {
        console.error("Failed to revoke trust devices after reset:", error);
      });
    }
    return { success: true, data: { success: true } };
  } catch (error) {
    if (!(error instanceof APIError)) throw error;
    // Validation failures keep the session so the user can retry; a reused/expired token never can.
    const code = resetErrorCode(error) ?? "";
    const terminal = INVALID_RESET_TOKEN_CODES.has(code);
    if (terminal) {
      await clearResetCookie();
    }
    return {
      success: false,
      code: terminal ? "invalid_reset_token" : "validation_error",
      error: error.message || "Failed to reset password",
    };
  }
}

export async function requestPasswordReset(): Promise<ActionOutcome<void>> {
  return withActionAuth<Record<string, never>, void>(
    async (context: ActionContext) => {
      const redirectTo = trustedResetVerifyUrl({
        afterPasswordReset: accountRoutes.security,
      });

      try {
        await auth.api.requestPasswordReset({
          body: {
            email: context.user.email,
            redirectTo,
          },
        });

        return { success: true, data: undefined };
      } catch (error) {
        if (error instanceof APIError) {
          return {
            success: false,
            error: error.message || "Failed to send password reset email",
          };
        }
        throw error;
      }
    },
  )({});
}
