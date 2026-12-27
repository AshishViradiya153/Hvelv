import "server-only";

import { env } from "@/lib/env";

/** Warn at boot: the sender skips cleanly when Resend is unconfigured, so a
 * no-email deployment must still start (mail is best-effort by design). */
export function assertEmailConfigured(): void {
  const missing = [
    !env.RESEND_API_KEY?.trim() && "RESEND_API_KEY",
    !env.EMAIL_SENDER_ADDRESS?.trim() && "EMAIL_SENDER_ADDRESS",
  ].filter((name): name is string => Boolean(name));

  if (missing.length > 0) {
    console.warn(
      `[email] Not configured - missing ${missing.join(", ")}; transactional mail will be skipped`,
    );
  }
}
