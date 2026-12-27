import type { ReactNode } from "react";
import type { I18n } from "@lingui/core";
import { Body, Container, Html, Preview, Section } from "react-email";

import {
  localeToHtmlDir,
  localeToHtmlLang,
} from "@hvelv/shared/lib/i18n/localeToHtmlLang";

import { authMsgs } from "../lib/authMessages";
import { EmailCallToAction } from "../primitives/emailCallToAction";
import { EmailFooter } from "../primitives/emailFooter";
import { EmailHead } from "../primitives/emailHead";
import { EmailLink } from "../primitives/emailLink";
import { EmailLogo } from "../primitives/emailLogo";
import { EmailMainText } from "../primitives/emailMainText";
import { EmailShadowText } from "../primitives/emailShadowText";
import { EmailTitle } from "../primitives/emailTitle";
import { emailBaseTextStyle, emailTheme } from "../theme/email-theme";

interface AuthEmailLayoutProps {
  i18n: I18n;
  preview?: string | undefined;
  manageUrl?: string | undefined;
  children: ReactNode;
}

export function AuthEmailLayout({
  i18n,
  preview,
  manageUrl,
  children,
}: AuthEmailLayoutProps) {
  const lang = localeToHtmlLang(i18n.locale);
  const dir = localeToHtmlDir(i18n.locale);

  return (
    <Html lang={lang} dir={dir}>
      <EmailHead />
      {preview ? <Preview>{preview}</Preview> : null}
      <Body
        style={{
          ...emailBaseTextStyle,
          backgroundColor: emailTheme.background.page,
          color: emailTheme.font.colors.primary,
          margin: 0,
          padding: "40px 16px",
        }}
      >
        <Container
          style={{
            maxWidth: emailTheme.layout.contentWidth,
            margin: "0 auto",
          }}
        >
          <EmailLogo />
          {children}
          <EmailFooter i18n={i18n} manageUrl={manageUrl} />
        </Container>
      </Body>
    </Html>
  );
}

export function AuthEmailHeading({ children }: { children: ReactNode }) {
  return <EmailTitle>{children}</EmailTitle>;
}

export function AuthEmailParagraph({ children }: { children: ReactNode }) {
  return <EmailMainText>{children}</EmailMainText>;
}

export function AuthEmailButton({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  return <EmailCallToAction href={href} label={label} />;
}

export function AuthEmailFallbackLink({
  url,
  i18n,
}: {
  url: string;
  i18n: I18n;
}) {
  return (
    <Section style={{ marginTop: "8px" }}>
      <EmailShadowText>{i18n._(authMsgs.fallbackLinkLabel)}</EmailShadowText>
      <EmailShadowText>
        <EmailLink href={url} color={emailTheme.font.colors.accent}>
          {url}
        </EmailLink>
      </EmailShadowText>
    </Section>
  );
}

export function AuthEmailFootnote({ children }: { children: ReactNode }) {
  return <EmailShadowText>{children}</EmailShadowText>;
}
