import { getSessionByHeaders } from "@/features/auth/server/session/core/getSessionByHeaders";
import {
  safeInviteFlag,
  safeInviteToken,
} from "@/features/auth/shared/flows/safeRedirect";
import { getOrgByIdWithRole } from "@/features/content/server/queries/org";
import { getOrganizationsForUser } from "@/features/content/server/queries/org/listOrganizationsForUser";

import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@hvelv/db";
import { isSingleEmail } from "@hvelv/shared/lib/recipientEmails";

import type {
  OrganizationContext,
  UserSessionContext,
} from "@/lib/api/context";
import { ApiError } from "@/lib/api/errors";

export async function listOrganizations(
  _request: NextRequest,
  context: UserSessionContext,
) {
  const organizations = await getOrganizationsForUser(context.userId);
  return NextResponse.json(organizations);
}
export async function getOrg(
  request: NextRequest,
  context: OrganizationContext,
) {
  // Session gateway resolves org from `organizationId`/`slug` and verifies membership.
  const requestedSlug = request.nextUrl.searchParams.get("slug")?.trim();
  if (requestedSlug && requestedSlug !== context.organization.slug) {
    throw new ApiError({
      code: "bad_request",
      message: "Organization locator does not match the resolved organization",
    });
  }

  const organization = await getOrgByIdWithRole(
    context.organizationId,
    context.role,
  );
  if (!organization) {
    throw new ApiError({
      code: "not_found",
      message: "Organization not found",
    });
  }
  return NextResponse.json(organization);
}
const INVITE_PREVIEW_NOT_FOUND = new ApiError({
  code: "not_found",
  message: "Organization not found",
});

// Only the unguessable invitation id proves possession of the invite.
// A bare email param proves nothing (anyone can supply any address), so
// email-only previews answer as if no org exists — no existence oracle.
async function getOrgInvitePreview(request: NextRequest, slug: string) {
  const emailParam = request.nextUrl.searchParams.get("email")?.trim();
  const email =
    emailParam && isSingleEmail(emailParam)
      ? emailParam.toLowerCase()
      : undefined;
  const rawInvitationId = safeInviteToken(
    request.nextUrl.searchParams.get("invitationId"),
  );
  const invitationId =
    rawInvitationId && z.uuid().safeParse(rawInvitationId).success
      ? rawInvitationId
      : undefined;
  if (!invitationId) throw INVITE_PREVIEW_NOT_FOUND;

  const invitation = await db.query.Invitation.findFirst({
    columns: { id: true },
    where: {
      status: "pending",
      expiresAt: { gt: new Date() },
      ...(email ? { email } : {}),
      ...(invitationId ? { id: invitationId } : {}),
      Organization: { slug },
    },
    with: {
      Organization: {
        // Only non-sensitive fields pre-auth; never expose the internal org id.
        columns: { name: true, slug: true },
      },
    },
  });
  const organization = invitation?.Organization;
  if (!organization) throw INVITE_PREVIEW_NOT_FOUND;

  return NextResponse.json({
    name: organization.name,
    slug: organization.slug,
    requiresAuth: true,
  });
}
export async function resolveOrganizationGet(request: NextRequest) {
  const inviteParam = safeInviteFlag(
    request.nextUrl.searchParams.get("invite"),
  );
  const slugParam = request.nextUrl.searchParams.get("slug")?.trim();
  if (!inviteParam || !slugParam) return null;
  const session = await getSessionByHeaders(request.headers);
  // A signed-in member takes the normal authenticated path; only the
  // unauthenticated invite landing page needs the identity preview.
  if (session) return null;
  return getOrgInvitePreview(request, slugParam);
}
