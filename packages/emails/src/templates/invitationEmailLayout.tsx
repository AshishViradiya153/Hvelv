import type { ReactNode } from "react";
import type { I18n } from "@lingui/core";
import { Img, Section } from "react-email";

import { htmlToPlainText } from "@hvelv/shared/lib/html";
import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { formatDateTime } from "../lib/dates";
import { inviteMsgs } from "../lib/inviteMessages";
import type { SecurityMeta } from "../lib/types";
import { EmailShadowText } from "../primitives/index";
import { emailTheme } from "../theme/email-theme";
import { AuthEmailLayout, AuthEmailParagraph } from "./authEmailLayout";

interface InvitationEmailLayoutProps {
  i18n: I18n;
  preview: string;
  organizationName: string;
  brandLogoUrl?: string | null | undefined;
  security?: SecurityMeta | null | undefined;
  timeZone?: string | undefined;
  hour12?: boolean | undefined;
  children: ReactNode;
}

function SecurityFootnotes({
  i18n,
  security,
  timeZone,
  hour12 = true,
}: {
  i18n: I18n;
  security: SecurityMeta;
  timeZone: string;
  hour12?: boolean | undefined;
}) {
  const t = msgTr(i18n);
  const lines: string[] = [];

  if (security.emailProtected) {
    lines.push(t(inviteMsgs.securityEmailRequired));
  }
  if (security.emailAuthenticated) {
    lines.push(t(inviteMsgs.securityOtp));
  }
  if (security.hasPassword) {
    lines.push(t(inviteMsgs.securityPassword));
  }
  if (security.enableAgreement) {
    lines.push(t(inviteMsgs.securityNda));
  }
  if (security.expiresAt) {
    lines.push(
      t(inviteMsgs.securityExpires, {
        date: formatDateTime(
          new Date(security.expiresAt),
          i18n.locale as AppLocale,
          timeZone,
          hour12,
        ),
      }),
    );
  }

  if (lines.length === 0) return null;

  return (
    <Section
      style={{
        borderTop: `1px solid ${emailTheme.border.color.highlighted}`,
        marginTop: "24px",
        paddingTop: "16px",
      }}
    >
      {lines.map((line) => (
        <EmailShadowText key={line}>{line}</EmailShadowText>
      ))}
    </Section>
  );
}

export function InvitationEmailLayout({
  i18n,
  preview,
  organizationName,
  brandLogoUrl,
  security,
  timeZone = "UTC",
  hour12 = true,
  children,
}: InvitationEmailLayoutProps) {
  return (
    <AuthEmailLayout i18n={i18n} preview={preview}>
      {brandLogoUrl ? (
        <Section style={{ marginBottom: "24px" }}>
          <Img
            src={brandLogoUrl}
            alt={organizationName}
            height={40}
            style={{ display: "block" }}
          />
        </Section>
      ) : null}

      {children}

      {security ? (
        <SecurityFootnotes
          i18n={i18n}
          security={security}
          timeZone={timeZone}
          hour12={hour12}
        />
      ) : null}

      <EmailShadowText>{organizationName}</EmailShadowText>
    </AuthEmailLayout>
  );
}

export function InvitationCustomMessage({
  i18n,
  senderName,
  message,
}: {
  i18n: I18n;
  senderName: string;
  message: string;
}) {
  const t = msgTr(i18n);
  if (!message.trim()) return null;

  const plainMessage = htmlToPlainText(message);

  return (
    <>
      <AuthEmailParagraph>
        <strong>{t(inviteMsgs.customMessageLabel, { senderName })}</strong>
      </AuthEmailParagraph>
      <AuthEmailParagraph>{plainMessage}</AuthEmailParagraph>
    </>
  );
}
