"use client";

import { skipToken, useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgQueryKey } from "@hvelv/shared/lib/orgSlugResolution";
import { isSingleEmail } from "@hvelv/shared/lib/recipientEmails";

import { isInviteReturnTo } from "@/features/auth";
import { fetcherSchema } from "@/lib/fetcher";
import { disabledQueryKey } from "@/lib/query/options";

interface InviteContext {
  organizationName: string;
  organizationSlug: string;
}

function parseInviteParam(returnTo: string, param: string): string | null {
  const queryIndex = returnTo.indexOf("?");
  if (queryIndex === -1) return null;
  try {
    return new URLSearchParams(returnTo.slice(queryIndex + 1)).get(param);
  } catch {
    return null;
  }
}

function parseInvitedEmail(returnTo: string): string | null {
  const queryIndex = returnTo.indexOf("?");
  if (queryIndex === -1) return null;
  let address: string | null;
  try {
    address = new URLSearchParams(returnTo.slice(queryIndex + 1)).get("email");
  } catch {
    return null;
  }
  const trimmed = address?.trim() ?? "";
  return isSingleEmail(trimmed) ? trimmed : null;
}

interface InviteOrg {
  /** Absent on the unauthenticated preview (never exposes the org id). */
  id?: string | undefined;
  name: string;
  slug: string;
  requiresAuth?: boolean | undefined;
}

const inviteOrgSchema = z.object({
  id: z.string().optional(),
  name: z.string(),
  slug: z.string(),
  requiresAuth: z.boolean().optional(),
});

export function useInviteContext(returnTo: string) {
  const isInvitationLink = isInviteReturnTo(returnTo);
  const orgSlugMatch = returnTo.match(/\/organization\/([^/?]+)/);
  const organizationSlug = orgSlugMatch ? orgSlugMatch[1] : null;

  const invitedEmail = isInvitationLink ? parseInvitedEmail(returnTo) : null;
  const invitationId = isInvitationLink
    ? parseInviteParam(returnTo, "invitationId")
    : null;

  // The preview endpoint verifies the pending invitation id before
  // disclosing the org name; email alone is not proof.
  const key =
    isInvitationLink && organizationSlug && invitationId
      ? `${orgQueryKey(organizationSlug, true)}&invitationId=${encodeURIComponent(invitationId)}${invitedEmail ? `&email=${encodeURIComponent(invitedEmail)}` : ""}`
      : null;

  const { data: orgData } = useQuery<InviteOrg>({
    queryKey: key
      ? [key]
      : disabledQueryKey("hooks/invitations/useInviteContext:key"),
    queryFn: key
      ? ({ signal }) => fetcherSchema(key, inviteOrgSchema, { signal })
      : skipToken,
  });

  const invitationContext: InviteContext | null =
    isInvitationLink && orgData?.name
      ? {
          organizationName: orgData.name,
          organizationSlug: orgData.slug,
        }
      : null;

  return { invitationContext, invitedEmail, isInvitationLink };
}
