import { auth } from "@/features/auth/server/core/auth";
import { invalidateMembership } from "@/features/auth/server/session/gateway/membershipCache";

import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { waitUntil } from "@vercel/functions";
import { z } from "zod";

import { and, db, eq, exists, gt, sql } from "@hvelv/db";
import { Invitation, Member, Organization } from "@hvelv/db/schema";

import {
  membershipLimitFor,
  seatCountsTx,
} from "@/features/billing/server/subscriptions/seatCounts";
import { invalidateOrgRefs } from "@/features/content/server/queries/org/listOrganizationsForUser";
import type { UserSessionContext } from "@/lib/api/context";
import { ApiError } from "@/lib/api/errors";
import { readJsonBody } from "@/lib/api/utils";
import { sha256Hex } from "@/lib/crypto/sha256";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { andAll } from "@/lib/db/sqlPredicates";
import { queueSeatQuantitySync } from "@/lib/trigger/queueSeatQuantitySync";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";
import { emitWebhook } from "@/lib/webhooks/emit";

const acceptInvitationBodySchema = z.object({
  invitationId: z.uuid().optional(),
  slug: z.string().max(100).optional(),
  inviteToken: z.string().min(16).max(128).optional(),
});

/** In-house accept in one tx under the invite-role lock.
 * Email-link accepts also require the emailed token when tokenHash set. */
export async function acceptInvitation(
  request: NextRequest,
  context: UserSessionContext,
) {
  // Stored emails are lowercased; match the same way.
  const userEmail = context.userEmail.trim().toLowerCase();
  const body = acceptInvitationBodySchema.parse(await readJsonBody(request));
  const { invitationId, slug: slugFromBody } = body;
  const slugParam =
    typeof slugFromBody === "string"
      ? slugFromBody
      : (request.nextUrl.searchParams.get("slug") ?? undefined);
  const inviteToken =
    body.inviteToken ??
    request.nextUrl.searchParams.get("inviteToken") ??
    undefined;

  let invitation;

  if (invitationId) {
    invitation = await db.query.Invitation.findFirst({
      where: {
        id: invitationId,
        email: userEmail,
        status: "pending",
        expiresAt: { gt: new Date() },
      },
      with: {
        Organization: {
          columns: { id: true, name: true, slug: true },
        },
      },
    });
  } else if (slugParam) {
    invitation = await db.query.Invitation.findFirst({
      where: {
        RAW: (t) =>
          andAll(
            eq(t.email, userEmail),
            eq(t.status, "pending"),
            gt(t.expiresAt, new Date()),
            exists(
              db
                .select({ one: sql`1` })
                .from(Organization)
                .where(
                  and(
                    eq(Organization.id, t.organizationId),
                    eq(Organization.slug, slugParam),
                  ),
                ),
            ),
          ),
      },
      with: {
        Organization: {
          columns: { id: true, name: true, slug: true },
        },
      },
    });
  }

  if (!invitation) {
    throw new ApiError({
      code: "not_found",
      message: "No pending invitation found",
    });
  }

  const organizationId = invitation.Organization.id;
  const invitationIdToAccept = invitation.id;

  const acceptState = { alreadyMember: false };
  await db.transaction(async (tx) => {
    // Org-wide lock serializes seat counting across concurrent accepts of
    // DIFFERENT invites (per-invitation lock alone races the seat cap);
    // the per-invitation lock additionally serializes vs update-role.
    await advisoryXactLock(tx, `invite-role:${organizationId}`);
    await advisoryXactLock(tx, `invite-role:${invitationIdToAccept}`);

    const row = await tx.query.Invitation.findFirst({
      where: { id: invitationIdToAccept },
    });
    if (
      !row ||
      row.status !== "pending" ||
      row.expiresAt <= new Date() ||
      row.email !== userEmail
    ) {
      throw new ApiError({
        code: "not_found",
        message: "No pending invitation found",
      });
    }

    // Email-link proof: when row.tokenHash set, presented token must
    // match. invitationId path exempt (verified session; email checked).
    if (row.tokenHash && (!invitationId || inviteToken)) {
      const presented = inviteToken ? sha256Hex(inviteToken) : null;
      if (!presented || !secureEqual(presented, row.tokenHash)) {
        throw new ApiError({
          code: "not_found",
          message: "No pending invitation found",
        });
      }
    }

    const user = await tx.query.User.findFirst({
      columns: { emailVerified: true },
      where: { id: context.userId },
    });
    if (!user?.emailVerified) {
      throw new ApiError({
        code: "forbidden",
        message: "Verify your email to accept this invitation",
      });
    }

    const existingMember = await tx.query.Member.findFirst({
      columns: { id: true },
      where: { organizationId, userId: context.userId },
    });
    if (existingMember) {
      // Idempotent success: the invite is fulfilled; flip it to accepted
      // so it leaves the pending list instead of zombie-looping.
      await tx
        .update(Invitation)
        .set({ status: "accepted" })
        .where(
          and(eq(Invitation.id, row.id), eq(Invitation.status, "pending")),
        );
      acceptState.alreadyMember = true;
      return;
    }

    // BA parity: deny when members >= membershipLimit (lapsed orgs limit
    // to the existing owner count; seatCountsTx null without a sub row,
    // so count members independently of it).
    const counts = await seatCountsTx(tx, organizationId);
    const memberCount = await tx.$count(
      Member,
      eq(Member.organizationId, organizationId),
    );
    if (memberCount >= membershipLimitFor(counts)) {
      throw new ApiError({
        code: "exceeded_limit",
        message:
          "Invitations are unavailable. Subscribe or restore access to accept invitations.",
      });
    }

    // Never grant owner via invitation; owner is transferred explicitly.
    const invitedRole = row.role === "admin" ? "admin" : "member";
    await tx.insert(Member).values({
      organizationId,
      userId: context.userId,
      role: invitedRole,
    });
    // Guarded flip: a cancel/decline landing after our re-read must win —
    // zero rows updated rolls back the Member insert with it.
    const flipped = await tx
      .update(Invitation)
      .set({ status: "accepted" })
      .where(and(eq(Invitation.id, row.id), eq(Invitation.status, "pending")))
      .returning({ id: Invitation.id });
    if (flipped.length === 0) {
      throw new ApiError({
        code: "not_found",
        message: "No pending invitation found",
      });
    }
    await emitWebhook({
      tx,
      organizationId,
      operation: { object: "member", action: "joined" },
      record: {
        organization_id: organizationId,
        member: { id: context.userId, role: invitedRole },
      },
      userId: row.inviterId,
    });
  });

  // Post-commit (best-effort): session active-org, caches, notify, seats.
  const setCookies: string[] = [];
  try {
    const response = await auth.api.setActiveOrganization({
      body: { organizationId },
      headers: request.headers,
      asResponse: true,
    });
    if (response.ok) setCookies.push(...response.headers.getSetCookie());
  } catch (error) {
    console.error("Failed to set active org after invite accept:", error);
  }
  await invalidateMembership({
    userId: context.userId,
    organizationId,
    slug: invitation.Organization.slug,
  }).catch((error: unknown) =>
    console.error("Membership invalidation after accept failed:", error),
  );
  await invalidateOrgRefs(context.userId).catch((error: unknown) =>
    console.error("Org refs invalidation after accept failed:", error),
  );
  if (!acceptState.alreadyMember) {
    try {
      const { emit, notifyMemberJoined } =
        await import("@/features/notifications/server/emitters");
      // Held retries must not delay the accept response (up to ~12s).
      waitUntil(
        emit("member:joined", () =>
          notifyMemberJoined(organizationId, context.userId),
        ),
      );
    } catch (error) {
      console.error("Failed to notify member joined:", error);
    }
    await queueSeatQuantitySync(organizationId).catch((error: unknown) =>
      console.error("Seat sync after invite accept failed:", error),
    );
  }

  const { invalidateInviteCache } = await import("@/lib/proxy/inviteRedirect");
  await invalidateInviteCache(context.userEmail);

  const result = NextResponse.json({
    success: true,
    message: "Invitation accepted",
    organization: invitation.Organization,
  });
  for (const cookie of setCookies) result.headers.append("set-cookie", cookie);
  return result;
}
