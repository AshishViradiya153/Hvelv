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

interface VerifyEmailProps {
  i18n: I18n;
  username: string;
  verifyUrl: string;
}

const VerifyEmail = ({ i18n, username, verifyUrl }: VerifyEmailProps) => {
  const t = msgTr(i18n);

  return (
    <AuthEmailLayout preview={t(authMsgs.verifySignUpPreview)} i18n={i18n}>
      <AuthEmailHeading>{t(authMsgs.verifySignUpHeadline)}</AuthEmailHeading>
      <AuthEmailParagraph>
        {t(authMsgs.verifySignUpBody, { username })}
      </AuthEmailParagraph>
      <AuthEmailButton href={verifyUrl} label={t(authMsgs.verifySignUpCta)} />
      <AuthEmailFallbackLink url={verifyUrl} i18n={i18n} />
      <AuthEmailFootnote>{t(authMsgs.verifySignUpFootnote)}</AuthEmailFootnote>
    </AuthEmailLayout>
  );
};

export default VerifyEmail;
