import "server-only";

import { waitUntil } from "@vercel/functions";

import { and, db, digestIdentifier, eq, inArray, sql } from "@hvelv/db";
import { Verification } from "@hvelv/db/schema";
import { authMsgs as authEmailMsg } from "@hvelv/emails/lib/authMessages";
import EmailChangeSecurityAlert from "@hvelv/emails/templates/emailChangeSecurityAlert";
import ExistingUserSignUpNotice from "@hvelv/emails/templates/existingUserSignUp";
import ResetPasswordEmail from "@hvelv/emails/templates/resetPassword";
import VerifyEmail from "@hvelv/emails/templates/verifyEmail";
import VerifyEmailChange from "@hvelv/emails/templates/verifyEmailChange";

import { staleResetTokenIdentifiers } from "@/features/auth/server/password/resetTokenRotation";
import { secondaryStorage } from "@/features/auth/server/session/cookies/secondaryStorage";
import { defined } from "@/lib/defined";
import { sendAuthEmail } from "@/lib/emails/authEmail";
import { emailI18nFor } from "@/lib/emails/i18n";
import { emailKey, hashEmailAnchor } from "@/lib/emails/keys";
import { isProduction } from "@/lib/env/envAccessors";

import { webAuthnOrigin } from "./authOrigins";

export async function sendVerificationEmail({
  user,
  url,
}: {
  user: {
    id: string;
    email: string;
    name?: string | null | undefined;
  };
  url: string;
  token: string;
}): Promise<void> {
  // BA verify URL used directly (single verify path; the custom
  // exchange->confirm cookie flow was deleted — BA redirects to the
  // callbackURL baked into `url` by the sign-up caller).
  const verifyPageUrl = url;
  const currentUser = await db.query.User.findFirst({
    columns: { email: true },
    where: { id: user.id },
  });
  const currentEmail = currentUser?.email || user.email;
  const newEmail = user.email;
  const isEmailChange = currentEmail.toLowerCase() !== newEmail.toLowerCase();
  if (isProduction() && isEmailChange) {
    // Alert the old address; a stolen session could move the account silently.
    waitUntil(
      (async () => {
        const i18n = await emailI18nFor({
          userId: user.id,
          email: currentEmail,
        });
        const username = user.name || defined(currentEmail.split("@")[0]);
        await sendAuthEmail({
          fromLocalPart: "security",
          to: currentEmail,
          subject: i18n._(authEmailMsg.subjectEmailChangeRequested),
          react: EmailChangeSecurityAlert({
            i18n,
            username,
            newEmail,
            currentEmail,
          }),
          idempotencyKey: emailKey(
            "email-change-alert",
            user.id,
            hashEmailAnchor(`${currentEmail}|${newEmail}`),
          ),
        });
      })().catch((error: unknown) => {
        console.error("❌ Failed to send email-change security alert:", error);
      }),
    );
  }
  if (isProduction()) {
    // Off the response path, but waitUntil keeps it alive on serverless.
    waitUntil(
      (async () => {
        const i18n = await emailI18nFor({
          userId: user.id,
          email: newEmail,
        });
        const username = user.name || defined(newEmail.split("@")[0]);
        await sendAuthEmail({
          fromLocalPart: "noreply",
          to: newEmail,
          subject: i18n._(
            isEmailChange
              ? authEmailMsg.subjectConfirmNewEmail
              : authEmailMsg.subjectConfirmEmail,
          ),
          react: isEmailChange
            ? VerifyEmailChange({
                i18n,
                username,
                currentEmail,
                newEmail,
                verifyUrl: verifyPageUrl,
              })
            : VerifyEmail({
                i18n,
                username,
                verifyUrl: verifyPageUrl,
              }),
          idempotencyKey: emailKey(
            "verify-email",
            user.id,
            hashEmailAnchor(verifyPageUrl),
          ),
        });
      })().catch((error: unknown) => {
        console.error("❌ Failed to send email verification:", error);
      }),
    );
  } else {
    console.warn(
      "🚀 DEVELOPMENT MODE - Email verification URL (copy this to test):",
    );
    console.warn("🔗", verifyPageUrl);
    if (isEmailChange) {
      console.warn(`📧 Email change: ${currentEmail} → ${newEmail}`);
    }
  }
}

export async function onExistingUserSignUp({
  user,
}: {
  user: { id: string; email: string };
}): Promise<void> {
  if (!isProduction()) return;
  waitUntil(
    (async () => {
      const i18n = await emailI18nFor({
        userId: user.id,
        email: user.email,
      });
      await sendAuthEmail({
        fromLocalPart: "noreply",
        to: user.email,
        subject: i18n._(authEmailMsg.subjectExistingUserSignUp),
        react: ExistingUserSignUpNotice({
          i18n,
          logInUrl: `${webAuthnOrigin}/log-in?email=1`,
        }),
        idempotencyKey: emailKey("existing-user-signup", user.id),
      });
    })().catch((error: unknown) => {
      console.error("❌ Failed to send existing-user sign-up notice:", error);
    }),
  );
}

export async function sendResetPassword({
  user,
  url,
}: {
  user: { id: string; email: string; name?: string | null | undefined };
  url: string;
}): Promise<void> {
  // Rotate on issue: sweep older sibling reset tokens. Strictly-older
  // ordering means overlapping requests can't delete each other's link.
  try {
    const parsed = new URL(url);
    const token =
      parsed.searchParams.get("token") ??
      parsed.pathname.split("/").filter(Boolean).pop();
    if (token) {
      const keep = digestIdentifier(`reset-password:${token}`);
      const rows = await db
        .select({
          identifier: Verification.identifier,
          createdAt: Verification.createdAt,
        })
        .from(Verification)
        .where(
          and(
            eq(Verification.value, user.id),
            sql`${Verification.identifier} LIKE 'reset-password:%'`,
          ),
        );
      const stale = staleResetTokenIdentifiers(rows, keep);
      if (stale.length > 0) {
        await db
          .delete(Verification)
          .where(
            and(
              eq(Verification.value, user.id),
              sql`${Verification.identifier} LIKE 'reset-password:%'`,
              inArray(Verification.identifier, stale),
            ),
          );
        const cache = secondaryStorage;
        if (cache) {
          await Promise.all(
            stale.map((identifier) =>
              cache.delete(`verification:${identifier}`),
            ),
          );
        }
      }
    }
  } catch (error) {
    console.error("Reset token rotation on issue failed:", error);
  }
  if (isProduction()) {
    waitUntil(
      (async () => {
        const i18n = await emailI18nFor({
          userId: user.id,
          email: user.email,
        });
        await sendAuthEmail({
          fromLocalPart: "noreply",
          to: user.email,
          subject: i18n._(authEmailMsg.subjectResetPassword),
          react: ResetPasswordEmail({
            i18n,
            username: user.name || defined(user.email.split("@")[0]),
            resetUrl: url,
          }),
          idempotencyKey: emailKey(
            "password-reset",
            user.id,
            hashEmailAnchor(url),
          ),
        });
      })().catch((error: unknown) => {
        console.error("❌ Failed to send password reset email:", error);
      }),
    );
  } else {
    console.warn(
      "🚀 DEVELOPMENT MODE - Password reset URL (copy this to test):",
    );
    console.warn("🔗", url);
  }
}
