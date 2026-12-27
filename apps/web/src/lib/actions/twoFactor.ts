"use server";

import { createOTP } from "@better-auth/utils/otp";
import { symmetricDecrypt } from "better-auth/crypto";

import { and, db, deleteVerification, eq, readVerification } from "@hvelv/db";
import { twoFactor } from "@hvelv/db/schema";

import { auth } from "@/features/auth/server/core/auth";
import {
  isFreshSession,
  withActionAuth,
  type ActionContext,
  type ActionOutcome,
} from "@/features/auth/server/flows/actionMiddleware";
import { type Enrollment } from "@/features/auth/shared/two-factor/twoFactorEnrollment";
import {
  INCOMPLETE_ENROLLMENT_CODES,
  TWO_FACTOR_ISSUER,
} from "@/features/auth/shared/two-factor/twoFactorPolicy";

async function deleteEnrollmentLease(userId: string) {
  await deleteVerification(db, "twoFactorEnrollment", userId);
}

async function deleteUnverifiedEnrollment(userId: string) {
  await db
    .delete(twoFactor)
    .where(and(eq(twoFactor.userId, userId), eq(twoFactor.verified, false)));
  await deleteEnrollmentLease(userId);
}

export async function cancelIncompleteEnrollment(): Promise<
  ActionOutcome<void>
> {
  return withActionAuth<Record<string, never>, void>(
    async (context: ActionContext) => {
      // Same step-up as getIncompleteEnrollment: deleting the enrollment
      // row must not be possible from a stolen long-lived cookie alone.
      if (!isFreshSession(context.session.createdAt)) {
        return {
          success: false,
          error:
            "Please sign in again to continue setting up two-factor authentication.",
          code: "reauth_required",
        };
      }
      const user = await db.query.User.findFirst({
        columns: { twoFactorEnabled: true },
        where: { id: context.user.id },
      });

      if (user?.twoFactorEnabled) {
        return { success: true, data: undefined };
      }

      await deleteUnverifiedEnrollment(context.user.id);
      return { success: true, data: undefined };
    },
  )({});
}

export async function getIncompleteEnrollment(): Promise<
  ActionOutcome<Enrollment | null>
> {
  return withActionAuth<Record<string, never>, Enrollment | null>(
    async (context: ActionContext) => {
      const user = await db.query.User.findFirst({
        columns: { twoFactorEnabled: true, email: true },
        where: { id: context.user.id },
      });

      if (!user || user.twoFactorEnabled) {
        return {
          success: true,
          data: null,
          code: INCOMPLETE_ENROLLMENT_CODES.alreadyEnabled,
        };
      }

      // Step-up BEFORE any prune below: disclosing secrets (and deleting
      // the pending enrollment) requires a fresh session (15 min) — a
      // stolen long-lived cookie must neither harvest nor abort setup.
      if (!isFreshSession(context.session.createdAt)) {
        return {
          success: false,
          error:
            "Please sign in again to continue setting up two-factor authentication.",
          code: "reauth_required",
        };
      }

      const lease = await readVerification(
        db,
        "twoFactorEnrollment",
        context.user.id,
      );

      // Lease is source of truth; orphan unverified rows are pruned.
      if (!lease) {
        await deleteUnverifiedEnrollment(context.user.id);
        return {
          success: true,
          data: null,
          code: INCOMPLETE_ENROLLMENT_CODES.noEnrollment,
        };
      }
      if (lease.expiresAt <= new Date()) {
        await deleteUnverifiedEnrollment(context.user.id);
        return {
          success: true,
          data: null,
          code: INCOMPLETE_ENROLLMENT_CODES.enrollmentExpired,
        };
      }

      const rows = await db
        .select()
        .from(twoFactor)
        .where(
          and(
            eq(twoFactor.userId, context.user.id),
            eq(twoFactor.verified, false),
          ),
        )
        .limit(1);
      const row = rows[0];

      if (!row?.secret || !row.backupCodes) {
        await deleteEnrollmentLease(context.user.id);
        return {
          success: true,
          data: null,
          code: INCOMPLETE_ENROLLMENT_CODES.enrollmentCorrupt,
        };
      }

      // Use the exact key material BA used to encrypt these fields:
      // a plain secret, or the versioned envelope keyring when
      // BETTER_AUTH_SECRETS rotation is configured.
      const { secretConfig } = await auth.$context;

      try {
        const plainSecret = await symmetricDecrypt({
          key: secretConfig,
          data: row.secret,
        });

        const backupRaw = await symmetricDecrypt({
          key: secretConfig,
          data: row.backupCodes,
        });

        const parsed = JSON.parse(backupRaw) as unknown;
        if (
          !Array.isArray(parsed) ||
          !parsed.every((c) => typeof c === "string")
        ) {
          return {
            success: true,
            data: null,
            code: INCOMPLETE_ENROLLMENT_CODES.enrollmentCorrupt,
          };
        }

        const totpURI = createOTP(plainSecret, {
          digits: 6,
        }).url(TWO_FACTOR_ISSUER, user.email);

        return {
          success: true,
          data: {
            totpURI,
            backupCodes: parsed,
          },
        };
      } catch (err) {
        console.error("getIncompleteEnrollment decrypt failed:", err);
        return {
          success: true,
          data: null,
          code: INCOMPLETE_ENROLLMENT_CODES.enrollmentCorrupt,
        };
      }
    },
  )({});
}
