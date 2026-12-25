import type { I18n } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { authMsgs } from "../lib/authMessages";
import {
  AuthEmailButton,
  AuthEmailFallbackLink,
  AuthEmailFootnote,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface OrganizationInvitationProps {
  i18n: I18n;
  invitedByUsername: string;
  invitedByEmail: string;
  organizationName: string;
  inviteLink: string;
  role?: string | undefined;
}

function invitationRoleLabel(
  role: string | undefined,
  t: ReturnType<typeof msgTr>,
): string {
  switch (role) {
    case "owner":
      return t(authMsgs.invitationRoleOwner);
    case "admin":
      return t(authMsgs.invitationRoleAdmin);
    case undefined:
    default:
      return t(authMsgs.invitationRoleMember);
  }
}

const OrganizationInvitation = ({
  i18n,
  invitedByUsername,
  invitedByEmail,
  organizationName,
  inviteLink,
  role,
}: OrganizationInvitationProps) => {
  const t = msgTr(i18n);
  const roleLabel = invitationRoleLabel(role, t);

  const preview = t(authMsgs.invitationPreview, { organizationName });
  const headline = t(authMsgs.invitationHeadline, { organizationName });
  const body = t(authMsgs.invitationBody, {
    invitedByUsername,
    invitedByEmail,
    organizationName,
    role: roleLabel,
  });

  return (
    <AuthEmailLayout preview={preview} i18n={i18n}>
      <AuthEmailHeading>{headline}</AuthEmailHeading>
      <AuthEmailParagraph>{body}</AuthEmailParagraph>
      <AuthEmailParagraph>{t(authMsgs.invitationSecondary)}</AuthEmailParagraph>
      <AuthEmailButton href={inviteLink} label={t(authMsgs.invitationCta)} />
      <AuthEmailFallbackLink url={inviteLink} i18n={i18n} />
      <AuthEmailFootnote>{t(authMsgs.invitationFootnote)}</AuthEmailFootnote>
    </AuthEmailLayout>
  );
};

export default OrganizationInvitation;
