"use client";

import type { ReactNode } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { cn } from "@hvelv/ui/lib/utils";

export type CheckEmailInboxVariant =
  "email-otp" | "password-reset" | "verify-account";

/** Webmail inbox for the recipient's provider; null when unknown. */
function webmailInboxUrl(email: string): string | null {
  const domain = email.split("@")[1]?.trim().toLowerCase();
  if (!domain) return null;
  if (domain === "gmail.com" || domain === "googlemail.com") {
    return "https://mail.google.com/mail/u/0/#inbox";
  }
  if (
    domain === "outlook.com" ||
    domain === "hotmail.com" ||
    domain === "live.com" ||
    domain === "msn.com"
  ) {
    return "https://outlook.live.com/mail/0/";
  }
  if (domain === "yahoo.com" || domain.endsWith(".yahoo.com")) {
    return "https://mail.yahoo.com/";
  }
  if (domain === "icloud.com" || domain === "me.com" || domain === "mac.com") {
    return "https://www.icloud.com/mail";
  }
  if (
    domain === "proton.me" ||
    domain === "protonmail.com" ||
    domain === "pm.me"
  ) {
    return "https://mail.proton.me/";
  }
  if (domain === "fastmail.com" || domain.endsWith(".fastmail.com")) {
    return "https://app.fastmail.com/mail/";
  }
  if (domain === "zoho.com" || domain.endsWith(".zoho.com")) {
    return "https://mail.zoho.com/";
  }
  if (domain === "aol.com") return "https://mail.aol.com/";
  if (domain === "gmx.com" || domain === "gmx.net" || domain === "gmx.de") {
    return "https://www.gmx.com/";
  }
  if (domain === "hey.com") return "https://app.hey.com/";
  return null;
}

interface CheckEmailInboxNoticeProps {
  email: string;
  variant?: CheckEmailInboxVariant | undefined;
  className?: string | undefined;
  footer?: ReactNode | undefined;
}

export function CheckEmailInboxNotice({
  email,
  variant = "email-otp",
  className,
  footer,
}: CheckEmailInboxNoticeProps) {
  const { t } = useLingui();
  const showInbox = variant === "email-otp";
  const inboxUrl = showInbox ? webmailInboxUrl(email) : null;

  const body =
    variant === "password-reset" ? (
      <Trans>
        We&apos;ve sent a password update link to{" "}
        <span className="text-foreground font-medium">{email}</span>. Open the
        email, confirm the link, then choose your new password.
      </Trans>
    ) : variant === "verify-account" ? (
      <Trans>
        We&apos;ve sent a verification link to{" "}
        <span className="text-foreground font-medium">{email}</span>. Open the
        email and click the link to finish signing up.
      </Trans>
    ) : (
      <Trans>
        We&apos;ve sent a 6-digit verification code to{" "}
        <span className="text-foreground font-medium">{email}</span>. Enter it
        below to continue.
      </Trans>
    );

  return (
    <div className={cn("space-y-3", className)}>
      <p className="text-foreground text-sm font-medium">
        <Trans>Check your email inbox</Trans>
      </p>
      <p className="text-muted-foreground text-sm">{body}</p>
      <p className="text-muted-foreground text-xs">
        <Trans>Check your spam folder if you don&apos;t see it.</Trans>
      </p>
      <div>
        {inboxUrl ? (
          <Button
            type="button"
            variant="link"
            className="h-auto p-0 text-sm"
            onClick={() => {
              window.open(inboxUrl, "_blank", "noopener,noreferrer");
            }}
            text={t`Open your email inbox`}
          />
        ) : null}
        {footer}
      </div>
    </div>
  );
}
