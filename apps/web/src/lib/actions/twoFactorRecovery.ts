"use server";

import { z } from "zod";

import { and, db, eq, gt, like, verificationId } from "@hvelv/db";
import { Verification } from "@hvelv/db/schema";
import { organizationIdSchema, userIdSchema } from "@hvelv/shared/lib/ids";

import {
  isFreshSession,
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { isAdmin } from "@/features/auth/shared/roles";
import {
  generateRecoveryCode,
  hashRecoveryCode,
  normalizeRecoveryCode,
} from "@/features/auth/shared/two-factor/recoveryCode";
import { RECOVERY_CODE_EXPIRY_SEC } from "@/features/auth/shared/two-factor/twoFactorPolicy";
import { notifySecurityAlert } from "@/features/notifications/server/emitters/org/security";
import { resolveAdminIds } from "@/features/notifications/server/resolve";
import { encodeBody } from "@/features/notifications/shared/bodies";
import { ApiError } from "@/lib/api/errors";
import { enforceRateLimit } from "@/lib/api/rateLimit";
import { env } from "@/lib/env";
import { accountRoutes } from "@/lib/utils/routes/accountRoutes";

const recoveryTargetSchema = z.object({
  organizationId: organizationIdSchema,
  targetUserId: userIdSchema,
});

const RECOVERY_IDENTIFIER_PREFIX = "2fa-recovery:";

function recoveryRowsFor(targetUserId: string) {
  return and(
    eq(Verification.value, targetUserId),
    like(Verification.identifier, `${RECOVERY_IDENTIFIER_PREFIX}%`),
  );
}

type TargetState =
  | { ok: true; twoFactorEnabled: boolean }
  | { ok: false; outcome: ActionOutcome<never> };

/** Guards: not self, org member, peer security admins are owner-only. */
async function resolveRecoveryTarget(
  context: OrgActionContext,
  targetUserId: string,
): Promise<TargetState> {
  const organizationId = context.organization.id;

  if (targetUserId === context.user.id) {
    return {
      ok: false,
      outcome: {
        success: false,
        error:
          "You can't generate a recovery code for yourself. Reset two-factor authentication from your own account security settings instead.",
        code: "recovery_target_invalid",
      },
    };
  }

  const membership = await db.query.Member.findFirst({
    columns: { id: true, role: true },
    where: { userId: targetUserId, organizationId },
  });
  if (!membership) {
    return {
      ok: false,
      outcome: {
        success: false,
        error: "This user is not a member of your organization.",
        code: "recovery_target_invalid",
      },
    };
  }

  const actorUnrestricted = isAdmin(context.role);
  if (!actorUnrestricted) {
    const auditAdmins = await resolveAdminIds(db, organizationId);
    if (membership.role === "owner" || auditAdmins.includes(targetUserId)) {
      return {
        ok: false,
        outcome: {
          success: false,
          error:
            "Only an organization owner can manage recovery codes for this member.",
          code: "forbidden",
        },
      };
    }
  }

  const targetUser = await db.query.User.findFirst({
    columns: { twoFactorEnabled: true },
    where: { id: targetUserId },
  });
  const enabled = await db.query.twoFactor.findFirst({
    columns: { verified: true },
    where: { userId: targetUserId },
  });
  const twoFactorEnabled = Boolean(
    targetUser?.twoFactorEnabled && enabled?.verified,
  );

  return { ok: true, twoFactorEnabled };
}

export const generateTwoFactorRecoveryCode = withActionAuthAndOrg(
  async (
    context: OrgActionContext,
    params: z.infer<typeof recoveryTargetSchema>,
  ): Promise<ActionOutcome<{ recoveryCode: string; expiresAt: string }>> => {
    if (!isFreshSession(context.session.createdAt)) {
      return {
        success: false,
        error: "Please sign in again to issue a recovery code.",
        code: "reauth_required",
      };
    }

    try {
      await enforceRateLimit({
        namespace: "public",
        identifier: `2fa-recovery-issue:${context.user.id}`,
        bucket: "auth-2fa-recovery-issue",
        limit: 5,
        windowSeconds: 15 * 60,
        failClosed: true,
      });
    } catch (error) {
      if (error instanceof ApiError) {
        return { success: false, error: error.message, code: error.code };
      }
      throw error;
    }

    const target = await resolveRecoveryTarget(context, params.targetUserId);
    if (!target.ok) return target.outcome;
    if (!target.twoFactorEnabled) {
      return {
        success: false,
        error:
          "This member hasn't set up two-factor authentication, so there is nothing to recover.",
        code: "recovery_target_invalid",
      };
    }

    const secret = env.BETTER_AUTH_SECRET;
    if (!secret) {
      return {
        success: false,
        error: "Server misconfigured",
        code: "MISSING_SECRET",
      };
    }

    const recoveryCode = generateRecoveryCode();
    const hashed = await hashRecoveryCode(
      secret,
      normalizeRecoveryCode(recoveryCode),
    );
    const expiresAt = new Date(Date.now() + RECOVERY_CODE_EXPIRY_SEC * 1000);

    await db.transaction(async (tx) => {
      await tx.delete(Verification).where(recoveryRowsFor(params.targetUserId));
      await tx.insert(Verification).values({
        identifier: verificationId("twoFactorRecovery", hashed),
        value: params.targetUserId,
        expiresAt,
      });
    });

    await notifySecurityAlert({
      organizationId: context.organization.id,
      userIds: [params.targetUserId],
      body: encodeBody("twoFactorRecoveryIssued", {}),
      deepLink: accountRoutes.security,
      dedupeKey: `security:2fa:recovery-issued:${params.targetUserId}:${Date.now()}`,
    });

    return {
      success: true,
      data: { recoveryCode, expiresAt: expiresAt.toISOString() },
    };
  },
  { minRole: "admin", schema: recoveryTargetSchema },
);

export const revokeTwoFactorRecoveryCode = withActionAuthAndOrg(
  async (
    context: OrgActionContext,
    params: z.infer<typeof recoveryTargetSchema>,
  ): Promise<ActionOutcome<{ revoked: boolean }>> => {
    const target = await resolveRecoveryTarget(context, params.targetUserId);
    if (!target.ok) return target.outcome;

    const deleted = await db
      .delete(Verification)
      .where(recoveryRowsFor(params.targetUserId))
      .returning({ id: Verification.id });
    return { success: true, data: { revoked: deleted.length > 0 } };
  },
  { minRole: "admin", schema: recoveryTargetSchema },
);

export const getTwoFactorRecoveryStatus = withActionAuthAndOrg(
  async (
    context: OrgActionContext,
    params: z.infer<typeof recoveryTargetSchema>,
  ): Promise<
    ActionOutcome<{
      pending: boolean;
      expiresAt: string | null;
      twoFactorEnabled: boolean;
    }>
  > => {
    const target = await resolveRecoveryTarget(context, params.targetUserId);
    if (!target.ok) return target.outcome;

    const rows = await db
      .select({ expiresAt: Verification.expiresAt })
      .from(Verification)
      .where(
        and(
          recoveryRowsFor(params.targetUserId),
          gt(Verification.expiresAt, new Date()),
        ),
      )
      .orderBy(Verification.expiresAt)
      .limit(1);
    const pending = rows[0];

    return {
      success: true,
      data: {
        pending: Boolean(pending),
        expiresAt: pending ? pending.expiresAt.toISOString() : null,
        twoFactorEnabled: target.twoFactorEnabled,
      },
    };
  },
  { minRole: "admin", schema: recoveryTargetSchema },
);
