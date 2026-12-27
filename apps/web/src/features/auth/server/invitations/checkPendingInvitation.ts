import "server-only";

import { NextResponse } from "next/server";

import { db } from "@hvelv/db";

interface PendingInvitationOptions {
  userEmail: string;
  organizationId?: string | undefined;
  slug?: string | undefined;
}

interface PendingInvitation {
  id: string;
  email: string;
  role: string;
  organization: {
    id: string;
    name: string;
    slug: string;
  };
}

async function getPendingInvitation({
  userEmail,
  organizationId,
  slug,
}: PendingInvitationOptions): Promise<PendingInvitation | null> {
  const email = userEmail.trim().toLowerCase();
  const pendingInvitation = await db.query.Invitation.findFirst({
    columns: {
      id: true,
      email: true,
      role: true,
    },
    where: {
      email,
      status: "pending",
      expiresAt: { gt: new Date() },
      ...(organizationId ? { organizationId } : {}),
      ...(slug ? { Organization: { slug } } : {}),
    },
    with: {
      Organization: {
        columns: {
          id: true,
          name: true,
          slug: true,
        },
      },
    },
  });

  if (!pendingInvitation) {
    return null;
  }

  return {
    id: pendingInvitation.id,
    email: pendingInvitation.email,
    role: pendingInvitation.role,
    organization: pendingInvitation.Organization,
  };
}

export async function checkPendingInvitation({
  userEmail,
  organizationId,
  slug,
}: PendingInvitationOptions): Promise<NextResponse | null> {
  const invitation = await getPendingInvitation({
    userEmail,
    organizationId,
    slug,
  });

  if (!invitation) {
    return null;
  }

  return NextResponse.json(
    {
      error: {
        code: "conflict",
        message: "You have a pending invitation to this organization",
      },
      invitation,
    },
    { status: 409 },
  );
}
