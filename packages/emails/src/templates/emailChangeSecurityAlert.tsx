import type { I18n } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { authMsgs } from "../lib/authMessages";
import {
  AuthEmailFootnote,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface EmailChangeAlertProps {
  i18n: I18n;
  username: string;
  currentEmail: string;
  newEmail: string;
}

const EmailChangeSecurityAlert = ({
  i18n,
  username,
  currentEmail,
  newEmail,
}: EmailChangeAlertProps) => {
  const t = msgTr(i18n);
  return (
    <AuthEmailLayout
      preview={i18n._(authMsgs.emailChangeRequestedPreview)}
      i18n={i18n}
    >
      <AuthEmailHeading>{i18n._(authMsgs.emailChangeTitle)}</AuthEmailHeading>
      <AuthEmailParagraph>
        {t(authMsgs.emailChangeGreeting, { username })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(authMsgs.emailChangeRequestedBody, { currentEmail, newEmail })}
      </AuthEmailParagraph>
      <AuthEmailFootnote>{i18n._(authMsgs.emailChangeNote)}</AuthEmailFootnote>
    </AuthEmailLayout>
  );
};

export default EmailChangeSecurityAlert;
