import "server-only";

import { safeInviteToken } from "@/features/auth";

import { resolveInvite } from "./resolveInvite";

export type InvitePageOptions = {
  searchParams: { [key: string]: string | string[] | undefined };
  effectiveEmail: string | null;
};

export async function withInviteParams(
  searchParams: { [key: string]: string | string[] | undefined },
  linkId: string,
  fallbackEmail?: string | null,
): Promise<InvitePageOptions> {
  const token = safeInviteToken(searchParams["invite"]);
  const resolved = await resolveInvite(token, linkId);
  const effectiveEmail = resolved?.email ?? fallbackEmail ?? null;

  return {
    searchParams: resolved
      ? { ...searchParams, email: resolved.email, inviteLocked: "1" }
      : searchParams,
    effectiveEmail,
  };
}
