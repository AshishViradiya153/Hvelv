import "server-only";

import { NextResponse } from "next/server";

import { db, deleteVerificationIfValue, putVerification } from "@hvelv/db";
import { canonicalEmail } from "@hvelv/shared/lib/recipientEmails";

import { generateOTP } from "@/features/auth";
import { hashToken } from "@/features/auth/server";
import {
  countWithin,
  releaseCounter,
} from "@/features/viewer/server/utils/tokens/viewCounters";
import { sendOtpEmail } from "@/lib/emails/sendOtp";

/** The id part of the row that holds a recipient's live code. */
export function viewOtpId(linkId: string, email: string): string {
  return `${linkId}:${canonicalEmail(email)}`;
}

export type Otp = { ok: true } | { ok: false; response: NextResponse };

/** Budgets follow the recipient (mail-bombing budget), not the caller IP. */
const OTP_MIN_INTERVAL_SEC = 60;
const OTP_MAX_PER_HOUR = 5;
const OTP_MAX_PER_LINK_PER_HOUR = 60;
const OTP_INTERVAL_SCOPE = "otp";
const OTP_RECIPIENT_HOUR_SCOPE = "otp-recipient-hour";
const OTP_LINK_HOUR_SCOPE = "otp-link-hour";

function otpEmailError(): Otp {
  return {
    ok: false,
    response: NextResponse.json(
      { message: "Failed to send verification code" },
      { status: 500 },
    ),
  };
}

function tooManyOtp(retryAfter: number): Otp {
  return {
    ok: false,
    response: NextResponse.json(
      {
        message: "Too many codes requested. Please try again shortly.",
        code: "OTP_RATE_LIMITED",
      },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    ),
  };
}

/** Store a hashed code (never the plaintext) and email it. */
export async function issueViewOtp(
  linkId: string,
  email: string,
): Promise<Otp> {
  const normalizedEmail = canonicalEmail(email);

  // Independent budgets; check them in parallel. The first refusal wins.
  const [perRecipient, perRecipientHour, perLinkHour] = await Promise.all([
    countWithin(
      OTP_INTERVAL_SCOPE,
      `${linkId}:${normalizedEmail}`,
      1,
      OTP_MIN_INTERVAL_SEC,
      { failClosed: true },
    ),
    countWithin(
      OTP_RECIPIENT_HOUR_SCOPE,
      `${linkId}:${normalizedEmail}`,
      OTP_MAX_PER_HOUR,
      60 * 60,
      { failClosed: true },
    ),
    countWithin(
      OTP_LINK_HOUR_SCOPE,
      linkId,
      OTP_MAX_PER_LINK_PER_HOUR,
      60 * 60,
      { failClosed: true },
    ),
  ]);
  if (!perRecipient.allowed) return tooManyOtp(perRecipient.retryAfter);
  if (!perRecipientHour.allowed) {
    return tooManyOtp(perRecipientHour.retryAfter);
  }
  if (!perLinkHour.allowed) return tooManyOtp(perLinkHour.retryAfter);

  const otpCode = generateOTP();
  const otpHash = hashToken(otpCode);
  const expiresAt = new Date(Date.now() + 10 * 60_000);

  // One live code per (link, recipient) — the upsert keeps it that way under races.
  await putVerification(db, {
    namespace: "otp",
    id: viewOtpId(linkId, normalizedEmail),
    scope: linkId,
    value: otpHash,
    expiresAt,
  });

  try {
    await sendOtpEmail(normalizedEmail, otpCode);
  } catch {
    // A code the viewer never received must not consume budgets or stay live.
    // Conditional delete + one decrement per increment keep concurrent requests intact.
    await Promise.allSettled([
      deleteVerificationIfValue(db, {
        namespace: "otp",
        id: viewOtpId(linkId, normalizedEmail),
        scope: linkId,
        value: otpHash,
      }),
      releaseCounter(OTP_INTERVAL_SCOPE, `${linkId}:${normalizedEmail}`),
      releaseCounter(OTP_RECIPIENT_HOUR_SCOPE, `${linkId}:${normalizedEmail}`),
      releaseCounter(OTP_LINK_HOUR_SCOPE, linkId),
    ]);
    return otpEmailError();
  }
  return { ok: true };
}
