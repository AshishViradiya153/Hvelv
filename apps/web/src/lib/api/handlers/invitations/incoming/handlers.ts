import { getIncomingInvitations } from "@/features/organization/server/queries/getOrgInvitations";
import { parseInvitationsParams } from "@/features/organization/shared/members/invitations";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { and, db, eq, gt } from "@hvelv/db";
import { Invitation } from "@hvelv/db/schema";

import type { UserSessionContext } from "@/lib/api/context";

export async function listIncomingInvitations(
  request: NextRequest,
  context: UserSessionContext,
) {
  const { searchParams } = request.nextUrl;

  if (searchParams.get("count") === "true") {
    const count = await db.$count(
      Invitation,
      and(
        eq(Invitation.email, context.userEmail.trim().toLowerCase()),
        eq(Invitation.status, "pending"),
        gt(Invitation.expiresAt, new Date()),
      ),
    );
    return NextResponse.json({ count });
  }

  // Always paginated (defaults: page 1, clamped perPage).
  const listParams = parseInvitationsParams(searchParams);
  const result = await getIncomingInvitations({
    userEmail: context.userEmail,
    ...listParams,
  });

  return NextResponse.json(result);
}
