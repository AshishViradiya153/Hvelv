import type { I18n } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { miscMsgs } from "../lib/miscMessages";
import {
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface AccountDeletedGoodbyeProps {
  i18n: I18n;
  userName: string | null;
}

const AccountDeletedGoodbye = ({
  i18n,
  userName,
}: AccountDeletedGoodbyeProps) => {
  const t = msgTr(i18n);
  const greeting = userName
    ? `${t(miscMsgs.accountGoodbyeGreeting)} ${userName},`
    : `${t(miscMsgs.accountGoodbyeGreeting)},`;

  return (
    <AuthEmailLayout preview={t(miscMsgs.accountGoodbyePreview)} i18n={i18n}>
      <AuthEmailHeading>{t(miscMsgs.accountGoodbyeHeadline)}</AuthEmailHeading>
      <AuthEmailParagraph>{greeting}</AuthEmailParagraph>
      <AuthEmailParagraph>{t(miscMsgs.accountGoodbyeBody1)}</AuthEmailParagraph>
      <AuthEmailParagraph>{t(miscMsgs.accountGoodbyeBody2)}</AuthEmailParagraph>
      <AuthEmailParagraph>{t(miscMsgs.accountGoodbyeReply)}</AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(miscMsgs.accountGoodbyeClosing)}
      </AuthEmailParagraph>
    </AuthEmailLayout>
  );
};

export default AccountDeletedGoodbye;
