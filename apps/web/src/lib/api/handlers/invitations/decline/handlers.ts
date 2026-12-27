import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { and, db, eq, gt } from "@hvelv/db";
import { Invitation } from "@hvelv/db/schema";

import type { UserSessionContext } from "@/lib/api/context";
import { ApiError } from "@/lib/api/errors";
import { readJsonBody } from "@/lib/api/utils";
import { queueSeatQuantitySync } from "@/lib/trigger/queueSeatQuantitySync";

const declineInvitationBodySchema = z.object({
  invitationId: z.uuid(),
});

export async function declineInvitation(
  request: NextRequest,
  context: UserSessionContext,
) {
  const { invitationId } = declineInvitationBodySchema.parse(
    await readJsonBody(request),
  );

  const invitation = await db.query.Invitation.findFirst({
    where: {
      id: invitationId,
      email: context.userEmail.trim().toLowerCase(),
      status: "pending",
      expiresAt: { gt: new Date() },
    },
    with: {
      Organization: {
        columns: { id: true, name: true, slug: true },
      },
    },
  });

  if (!invitation) {
    throw new ApiError({
      code: "not_found",
      message: "No pending invitation found",
    });
  }

  // Status transition (never DELETE): keeps the audit trail and makes a
  // racing accept lose cleanly via the rowcount check.
  const declined = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(Invitation)
      .set({ status: "declined" })
      .where(
        and(
          eq(Invitation.id, invitation.id),
          eq(Invitation.email, context.userEmail.trim().toLowerCase()),
          eq(Invitation.status, "pending"),
          gt(Invitation.expiresAt, new Date()),
        ),
      )
      .returning({ id: Invitation.id });
    if (!updated) return false;
    return true;
  });
  if (!declined) {
    throw new ApiError({
      code: "not_found",
      message: "No pending invitation found",
    });
  }

  // Declining frees the seat the pending invitation reserved. Best-effort:
  // the row is already updated, so a queue failure must not surface as a
  // 500 (seat sweep heals drift regardless).
  await queueSeatQuantitySync(invitation.Organization.id).catch(
    (error: unknown) => {
      console.error("[invitations] seat sync queue failed on decline", error);
    },
  );

  const { invalidateInviteCache } = await import("@/lib/proxy/inviteRedirect");
  await invalidateInviteCache(context.userEmail);

  return NextResponse.json({
    success: true,
    message: "Invitation declined",
  });
}
