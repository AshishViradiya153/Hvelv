import "server-only";

import type { ReactElement } from "react";

import { sendEmail } from "@/lib/emails/sender";

/** Auth mail sends direct (no outbox by decision): the sender's retries
 * and idempotency keys cover transient Resend failures. */
export async function sendAuthEmail(params: {
  idempotencyKey: string;
  to: string;
  fromLocalPart: string;
  subject: string;
  react: ReactElement;
  replyTo?: string | undefined;
  /** Bound the wait on request-path sends (OTP): caller fails fast. */
  maxAttempts?: number | undefined;
  timeoutMs?: number | undefined;
}): Promise<void> {
  await sendEmail({
    fromLocalPart: params.fromLocalPart,
    to: params.to,
    subject: params.subject,
    react: params.react,
    replyTo: params.replyTo,
    idempotencyKey: params.idempotencyKey,
    maxAttempts: params.maxAttempts,
    timeoutMs: params.timeoutMs,
  });
}
