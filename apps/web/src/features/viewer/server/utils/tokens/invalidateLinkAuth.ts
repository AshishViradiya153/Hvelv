import "server-only";

import { db, like, or, verificationScopePrefix } from "@hvelv/db";
import { Verification } from "@hvelv/db/schema";

/** Call after any access-policy change (password, allow/deny, OTP, agreement). */
export async function clearLinkAuth(linkId: string): Promise<void> {
  await db
    .delete(Verification)
    .where(
      or(
        like(
          Verification.identifier,
          `${verificationScopePrefix("linkVerification", linkId)}%`,
        ),
        like(
          Verification.identifier,
          `${verificationScopePrefix("otp", linkId)}%`,
        ),
      ),
    );
}
