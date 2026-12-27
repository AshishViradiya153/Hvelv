import type { I18n } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  invitationCtaLabel,
  inviteEmailCopy,
  inviteMsgs as m,
} from "../lib/inviteMessages";
import type { InviteContext, SecurityMeta } from "../lib/types";
import {
  AuthEmailButton,
  AuthEmailFallbackLink,
  AuthEmailHeading,
  AuthEmailParagraph,
} from "./authEmailLayout";
import {
  InvitationCustomMessage,
  InvitationEmailLayout,
} from "./invitationEmailLayout";

export interface LinkInvitationEmailProps {
  i18n: I18n;
  linkTypeContext: InviteContext;
  organizationName: string;
  senderName: string;
  senderEmail: string;
  contentName: string;
  customMessage?: string | null | undefined;
  inviteUrl: string;
  brandLogoUrl?: string | null | undefined;
  security?: SecurityMeta | null | undefined;
  timeZone?: string | undefined;
  hour12?: boolean | undefined;
  isReminder?: boolean | undefined;
}

export function LinkInvitationEmail({
  i18n,
  linkTypeContext,
  organizationName,
  senderName,
  senderEmail,
  contentName,
  customMessage,
  inviteUrl,
  brandLogoUrl,
  security,
  timeZone,
  hour12,
  isReminder = false,
}: LinkInvitationEmailProps) {
  const t = msgTr(i18n);
  const vars = { senderName, contentName, organizationName };
  const copy = inviteEmailCopy(linkTypeContext, isReminder);

  return (
    <InvitationEmailLayout
      i18n={i18n}
      preview={t(copy.preview)}
      organizationName={organizationName}
      brandLogoUrl={brandLogoUrl}
      security={security}
      timeZone={timeZone}
      hour12={hour12}
    >
      <AuthEmailHeading>{t(copy.headline, vars)}</AuthEmailHeading>
      <AuthEmailParagraph>{t(m.greeting)}</AuthEmailParagraph>
      <InvitationCustomMessage
        i18n={i18n}
        senderName={senderName}
        message={customMessage ?? ""}
      />
      <AuthEmailButton
        href={inviteUrl}
        label={invitationCtaLabel(i18n, linkTypeContext, isReminder)}
      />
      <AuthEmailFallbackLink url={inviteUrl} i18n={i18n} />
      <AuthEmailParagraph>
        {t(m.sentBy, { senderName, senderEmail, organizationName })}
      </AuthEmailParagraph>
    </InvitationEmailLayout>
  );
}
