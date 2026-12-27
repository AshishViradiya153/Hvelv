import "server-only";

import { sameEmail } from "@/features/viewer/server";

import { resolveInvite } from "./resolveInvite";

export async function isInviteProof(
  token: string | null | undefined,
  linkId: string,
  email: string,
): Promise<boolean> {
  const resolved = await resolveInvite(token, linkId);
  if (!resolved) return false;

  return sameEmail(resolved.email, email);
}

export function inviteSkipsOtp(emailAuthenticated: boolean): boolean {
  // The emailed token proves inbox access, so it skips OTP only on links
  // without emailAuthenticated; OTP links are never downgraded.
  return !emailAuthenticated;
}
