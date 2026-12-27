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

interface ResetPasswordEmailProps {
  i18n: I18n;
  username: string;
  resetUrl: string;
}

const ResetPasswordEmail = ({
  i18n,
  username,
  resetUrl,
}: ResetPasswordEmailProps) => {
  const t = msgTr(i18n);

  return (
    <AuthEmailLayout
      preview={i18n._(authMsgs.resetPasswordPreview)}
      i18n={i18n}
    >
      <AuthEmailHeading>
        {i18n._(authMsgs.resetPasswordHeadline)}
      </AuthEmailHeading>
      <AuthEmailParagraph>
        {t(authMsgs.resetPasswordBody, { username })}
      </AuthEmailParagraph>
      <AuthEmailButton
        href={resetUrl}
        label={i18n._(authMsgs.resetPasswordCta)}
      />
      <AuthEmailFallbackLink url={resetUrl} i18n={i18n} />
      <AuthEmailFootnote>
        {i18n._(authMsgs.resetPasswordFootnote)}
      </AuthEmailFootnote>
    </AuthEmailLayout>
  );
};

export default ResetPasswordEmail;
