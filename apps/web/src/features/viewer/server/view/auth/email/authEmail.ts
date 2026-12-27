import "server-only";

import { canonicalEmail } from "@hvelv/shared/lib/recipientEmails";

import type { Session } from "@/features/auth";

export function sameEmail(
  left: string | null | undefined,
  right: string | null | undefined,
): boolean {
  const a = left ? canonicalEmail(left) : "";
  const b = right ? canonicalEmail(right) : "";
  return Boolean(a && b && a === b);
}

export type AuthEmail = {
  email: string | null;
  verified: boolean;
};

function sessionOwnsEmail(session: Session | null, email: string): boolean {
  const sessionEmail = session?.user.email.trim();
  return Boolean(sessionEmail && sameEmail(sessionEmail, email));
}

export function authEmailVerify(input: {
  session: Session | null;
  email: string | undefined | null;
}): AuthEmail {
  const sessionEmail = input.session?.user.email.trim();
  if (!sessionEmail) {
    return {
      email: input.email?.trim() || input.email || null,
      verified: false,
    };
  }

  const requestEmail = input.email?.trim() || "";
  if (!requestEmail || sessionOwnsEmail(input.session, requestEmail)) {
    return {
      email: sessionEmail,
      verified: true,
    };
  }

  return {
    email: requestEmail,
    verified: false,
  };
}
