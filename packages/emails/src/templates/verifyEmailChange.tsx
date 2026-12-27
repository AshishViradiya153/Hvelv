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

interface VerifyEmailChangeProps {
  i18n: I18n;
  username: string;
  currentEmail: string;
  newEmail: string;
  verifyUrl: string;
}

const VerifyEmailChange = ({
  i18n,
  username,
  currentEmail,
  newEmail,
  verifyUrl,
}: VerifyEmailChangeProps) => {
  const t = msgTr(i18n);

  return (
    <AuthEmailLayout preview={i18n._(authMsgs.emailChangePreview)} i18n={i18n}>
      <AuthEmailHeading>
        {i18n._(authMsgs.emailChangeHeadline)}
      </AuthEmailHeading>
      <AuthEmailParagraph>
        {t(authMsgs.emailChangeGreeting, { username })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(authMsgs.emailChangeBody, { currentEmail, newEmail })}
      </AuthEmailParagraph>
      <AuthEmailButton
        href={verifyUrl}
        label={i18n._(authMsgs.emailChangeCta)}
      />
      <AuthEmailFallbackLink url={verifyUrl} i18n={i18n} />
      <AuthEmailFootnote>
        {i18n._(authMsgs.emailChangeFootnote)}
      </AuthEmailFootnote>
    </AuthEmailLayout>
  );
};

export default VerifyEmailChange;
