import type { SecurityMeta } from "@/features/sharing/server/invitations/tokens/securityMeta";
import type { InviteContext } from "@/features/sharing/shared/invitations/shared";

import "server-only";

import type { I18n } from "@lingui/core";

import { inviteEmailCopy } from "@hvelv/emails/lib/inviteMessages";
import { LinkInvitationEmail } from "@hvelv/emails/templates/linkInvitation";

import { emailI18nAndTimeZone } from "@/lib/emails/i18n";
import { sendEmail } from "@/lib/emails/sender";
import { sendLocalizedEmail } from "@/lib/emails/sendLocalized";

export interface InviteEmailOptions {
  to: string;
  linkTypeContext: InviteContext;
  organizationName: string;
  senderName: string;
  senderEmail: string;
  contentName: string;
  customMessage?: string | null | undefined;
  inviteUrl: string;
  replyTo?: string | undefined;
  brandLogoUrl?: string | null | undefined;
  security?: SecurityMeta | null | undefined;
  isReminder?: boolean | undefined;
  subjectOverride?: string | undefined;
  idempotencyKey?: string | undefined;
}

function renderInvitationEmail(
  params: InviteEmailOptions,
  i18n: I18n,
  timeZone: string,
  hour12: boolean,
) {
  return (
    <LinkInvitationEmail
      i18n={i18n}
      linkTypeContext={params.linkTypeContext}
      organizationName={params.organizationName}
      senderName={params.senderName}
      senderEmail={params.senderEmail}
      contentName={params.contentName}
      customMessage={params.customMessage}
      inviteUrl={params.inviteUrl}
      brandLogoUrl={params.brandLogoUrl}
      security={params.security}
      timeZone={timeZone}
      hour12={hour12}
      isReminder={params.isReminder}
    />
  );
}

export async function sendInviteEmail(
  params: InviteEmailOptions,
): Promise<{ id?: string | undefined }> {
  const subjectOverride = params.subjectOverride?.trim();

  if (subjectOverride && !params.isReminder) {
    const { i18n, timeZone, hour12 } = await emailI18nAndTimeZone({
      email: params.to,
    });
    return sendEmail({
      fromLocalPart: "noreply",
      to: params.to,
      replyTo: params.replyTo ?? params.senderEmail,
      subject: subjectOverride,
      react: renderInvitationEmail(params, i18n, timeZone, hour12),
      idempotencyKey: params.idempotencyKey,
    });
  }

  const subjectMsg = inviteEmailCopy(
    params.linkTypeContext,
    params.isReminder ?? false,
  ).subject;

  return sendLocalizedEmail({
    to: params.to,
    fromLocalPart: "noreply",
    replyTo: params.replyTo ?? params.senderEmail,
    subject: subjectMsg,
    subjectValues: {
      organizationName: params.organizationName,
      contentName: params.contentName,
    },
    render: ({ i18n, timeZone, hour12 }) =>
      renderInvitationEmail(params, i18n, timeZone, hour12),
    idempotencyKey: params.idempotencyKey,
  });
}
