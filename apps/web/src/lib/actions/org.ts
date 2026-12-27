"use server";

import { headers } from "next/headers";
import { tasks } from "@trigger.dev/sdk/v3";
import { waitUntil } from "@vercel/functions";
import { z } from "zod";

import { db, eq } from "@hvelv/db";
import { Member } from "@hvelv/db/schema";
import { nameField } from "@hvelv/shared/api/schemas/v1-writes";
import { organizationIdSchema } from "@hvelv/shared/lib/ids";

import { auth } from "@/features/auth/server/core/auth";
import { evaluateOwnedOrgGate } from "@/features/auth/server/core/organizationCreateGate";
import {
  isFreshSession,
  withActionAuth,
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { invalidateMembership } from "@/features/auth/server/session/gateway/membershipCache";
import type { Organization } from "@/features/auth/shared/core/authClient";
import { ApiError, fromZodError } from "@/lib/api/errors";
import { updateOrganizationFields } from "@/lib/api/handlers/organizations/updateOrgFields";
import { transferOwnedContentTx } from "@/lib/api/session/contentTransfer.service";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { andAll } from "@/lib/db/sqlPredicates";
import { checkOrg } from "@/lib/deletion/checkOrg";
import type { OrganizationTaskPayload } from "@/lib/deletion/types";
import { sendOrgGoodbye } from "@/lib/emails/sendOrgGoodbye";
import { sendOwnershipTransferred } from "@/lib/emails/sendOwnershipTransferred";
import { isValidIanaTz, normalizeTimeZone } from "@/lib/localization/tz";

type CreateOrgInput = {
  name: string;
  slug: string;
  metadata?: Record<string, unknown> | undefined;
};

/** Org-less action (caller is creating one): session-only; denials return ActionOutcome, never throw. */
export const createNewOrganization = withActionAuth<
  CreateOrgInput,
  Organization
>(async (context, data) => {
  // No outer lock: authorizeOrgCreation (BA before-hook) owns the
  // per-user creation lock across validation + insert.
  const headersList = await headers();
  const gate = await evaluateOwnedOrgGate(context.user.id);
  if (!gate.ok) {
    return {
      success: false,
      error:
        gate.reason === "trial"
          ? "You already own an organization on a free trial. Subscribe or finish that trial before creating another."
          : "You already have an organization that has not finished setup. Complete onboarding before creating another.",
      code: "forbidden",
    };
  }
  const response: unknown = await auth.api.createOrganization({
    headers: headersList,
    body: {
      name: data.name,
      slug: data.slug,
      metadata: data.metadata,
    },
  });
  const organization = response as Organization;
  const { id, name, slug, createdAt, logo } = organization;
  const metadata: unknown = organization.metadata;
  return {
    success: true,
    data: { id, name, slug, createdAt, logo, metadata },
  };
});
const socialLinksSchema = z
  .record(z.string(), z.union([z.url(), z.literal("")]).optional())
  .optional();
const updateOrgSchema = z.object({
  organizationId: organizationIdSchema,
  name: nameField().optional(),
  logo: z.string().max(2048, "Logo value is too long").nullable().optional(),
  description: z
    .string()
    .max(280, "Description must be 280 characters or fewer")
    .optional(),
  brandUrl: z
    .string()
    .optional()
    .transform((v) => (v == null ? undefined : v.trim() === "" ? "" : v.trim()))
    .refine(
      (v) => v === undefined || v === "" || z.url().safeParse(v).success,
      "Must be a valid URL",
    ),
  socialLinks: socialLinksSchema,
  twoFactorRequired: z.boolean().optional(),
  timezone: z
    .string()
    .nullable()
    .optional()
    .refine(
      (tz) => tz === null || tz === undefined || isValidIanaTz(tz),
      "Invalid IANA time zone",
    )
    .transform((tz) =>
      tz === null || tz === undefined ? tz : (normalizeTimeZone(tz) ?? null),
    ),
});
interface OrgUpdateOptions {
  organizationId: string;
  name?: string | undefined;
  logo?: string | null | undefined;
  description?: string | undefined;
  brandUrl?: string | undefined;
  socialLinks?: Record<string, string> | undefined;
  twoFactorRequired?: boolean | undefined;
  timezone?: string | null | undefined;
}
export const updateOrg = withActionAuthAndOrg<
  OrgUpdateOptions,
  {
    id: string;
    name: string;
  }
>(
  async (
    context: OrgActionContext,
    params: OrgUpdateOptions,
  ): Promise<
    ActionOutcome<{
      id: string;
      name: string;
    }>
  > => {
    const validationResult = updateOrgSchema.safeParse(params);
    if (!validationResult.success) {
      const { error } = fromZodError(validationResult.error);
      return { success: false, error: error.message };
    }
    const validated = validationResult.data;
    const organizationId = context.organization.id;
    const body: Record<string, unknown> = {};
    if (validated.name !== undefined) body["name"] = validated.name;
    if (validated.logo !== undefined) body["logo"] = validated.logo;
    if (validated.description !== undefined)
      body["description"] = validated.description;
    if (validated.brandUrl !== undefined) body["brandUrl"] = validated.brandUrl;
    if (validated.socialLinks !== undefined)
      body["socialLinks"] = validated.socialLinks;
    if (validated.timezone !== undefined) body["timezone"] = validated.timezone;
    if (validated.twoFactorRequired !== undefined)
      body["twoFactorRequired"] = validated.twoFactorRequired;
    if (Object.keys(body).length === 0) {
      return {
        success: true,
        data: {
          id: context.organization.id,
          name: context.organization.name,
        },
      };
    }
    try {
      const organization = await updateOrganizationFields({
        organizationId,
        role: context.role,
        actorUserId: context.user.id,
        body,
      });
      return {
        success: true,
        data: { id: organization?.id ?? "", name: organization?.name ?? "" },
      };
    } catch (error) {
      return {
        success: false,
        error:
          error instanceof ApiError
            ? error.message
            : "Failed to update organization",
      };
    }
  },
  { minRole: "admin", allowLapsedOrg: true },
);
interface OrgDeleteOptions {
  organizationId: string;
}
/** Only owners may delete an organization. */
export const deleteOrg = withActionAuthAndOrg<OrgDeleteOptions, void>(
  async (
    context: OrgActionContext,
    _params: OrgDeleteOptions,
  ): Promise<ActionOutcome<void>> => {
    // Step-up: org deletion requires a fresh session (15 min), mirroring
    // better-auth freshAge for sensitive operations.
    if (!isFreshSession(context.session.createdAt)) {
      return {
        success: false,
        error: "Please sign in again to delete this organization.",
        code: "reauth_required",
      };
    }
    const organizationId = context.organization.id;
    const check = await checkOrg({
      organizationId,
      role: context.organizationMember.role,
    });
    if (!check.canDelete) {
      return {
        success: false,
        error: check.gates[0]?.message ?? "Organization cannot be deleted.",
      };
    }
    const deletePayload = {
      organizationId,
      requestedByUserId: context.user.id,
    } satisfies OrganizationTaskPayload;
    await tasks.trigger("delete-organization", deletePayload);
    const to = context.user.email.trim();
    if (to) {
      waitUntil(
        sendOrgGoodbye({
          to,
          name: context.user.name,
          orgName: check.orgName ?? "organization",
        }).catch((err: unknown) => {
          console.error("Org goodbye email failed (delete still queued):", err);
        }),
      );
    }
    return { success: true, data: undefined };
  },
  {
    ownerOnly: true,
    allowLapsedOrg: true,
  },
);
const transferOwnershipSchema = z.object({
  organizationId: organizationIdSchema,
  newOwnerMemberId: z.string().min(1),
});
interface TransferOwnershipOptions {
  organizationId: string;
  newOwnerMemberId: string;
}
/** Owner only. */
export const transferOrgOwnership = withActionAuthAndOrg<
  TransferOwnershipOptions,
  {
    success: boolean;
  }
>(
  async (
    context: OrgActionContext,
    params: TransferOwnershipOptions,
  ): Promise<
    ActionOutcome<{
      success: boolean;
    }>
  > => {
    const validated = transferOwnershipSchema.parse(params);
    const organizationId = context.organization.id;
    const currentOwnerMemberId = context.organizationMember.id;
    const targetMember = await db.query.Member.findFirst({
      columns: { id: true, userId: true, role: true },
      where: { id: validated.newOwnerMemberId, organizationId },
      with: {
        User: { columns: { email: true, name: true } },
      },
    });
    if (!currentOwnerMemberId) {
      return { success: false, error: "Current owner membership not found." };
    }
    if (!targetMember) {
      return { success: false, error: "Selected member was not found." };
    }
    if (targetMember.userId === context.user.id) {
      return {
        success: false,
        error: "You are already the owner of this organization.",
      };
    }
    const organization = context.organization;
    await db.transaction(async (tx) => {
      // Take the shared assign-role lock first (fixed order everywhere):
      // transfer must serialize against remove/assign, or a concurrent
      // self-leave can delete the only owner mid-transfer.
      await advisoryXactLock(tx, `assign-role:${organizationId}`);
      await advisoryXactLock(tx, `org-owner-transfer:${organizationId}`);
      const liveOwners = await tx
        .select({ memberId: Member.id })
        .from(Member)
        .where(
          andAll(
            eq(Member.organizationId, organizationId),
            eq(Member.role, "owner"),
          ),
        )
        .limit(2);
      if (
        liveOwners.length !== 1 ||
        liveOwners[0]?.memberId !== currentOwnerMemberId
      ) {
        throw new ApiError({
          code: "conflict",
          message: "Ownership changed. Reload and try again.",
        });
      }
      const liveTarget = await tx
        .select({ id: Member.id, role: Member.role })
        .from(Member)
        .where(
          andAll(
            eq(Member.id, targetMember.id),
            eq(Member.organizationId, organizationId),
          ),
        )
        .limit(1);
      const [live] = liveTarget;
      if (!live || live.role === "owner") {
        throw new ApiError({
          code: "conflict",
          message: "This member is no longer available for ownership transfer.",
        });
      }
      await tx
        .update(Member)
        .set({ role: "admin" })
        .where(
          andAll(
            eq(Member.organizationId, organizationId),
            eq(Member.userId, context.user.id),
          ),
        );
      await tx
        .update(Member)
        .set({ role: "owner" })
        .where(
          andAll(
            eq(Member.organizationId, organizationId),
            eq(Member.id, targetMember.id),
          ),
        );
      await transferOwnedContentTx(tx, {
        organizationId,
        fromUserId: context.user.id,
        toUserId: targetMember.userId,
      });
    });
    const newOwnerEmail = targetMember.User.email.trim();
    if (newOwnerEmail) {
      waitUntil(
        sendOwnershipTransferred({
          newOwnerEmail,
          newOwnerUserId: targetMember.userId,
          newOwnerName: targetMember.User.name,
          organizationName: organization.name,
          organizationSlug: organization.slug,
          previousOwnerName: context.user.name,
        }).catch((emailError: unknown) => {
          console.error(
            "Ownership transferred email failed (transfer still completed):",
            emailError,
          );
        }),
      );
    }
    await Promise.all([
      invalidateMembership({
        userId: context.user.id,
        organizationId,
        slug: organization.slug,
      }),
      invalidateMembership({
        userId: targetMember.userId,
        organizationId,
        slug: organization.slug,
      }),
    ]);
    return { success: true, data: { success: true } };
  },
  {
    ownerOnly: true,
  },
);
