import type { I18n } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { FOUNDER_CALL_URL, SUPPORT_EMAIL } from "../lib/emailConstants";
import { miscMsgs } from "../lib/miscMessages";
import { EmailSecondaryCallToAction } from "../primitives/index";
import {
  AuthEmailButton,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface OrgDeletedGoodbyeProps {
  i18n: I18n;
  userName: string | null;
  organizationName: string;
}

const OrganizationDeletedGoodbye = ({
  i18n,
  userName,
  organizationName,
}: OrgDeletedGoodbyeProps) => {
  const t = msgTr(i18n);
  const greeting = userName
    ? `${t(miscMsgs.orgGoodbyeGreeting)} ${userName},`
    : `${t(miscMsgs.orgGoodbyeGreeting)},`;

  return (
    <AuthEmailLayout preview={t(miscMsgs.orgGoodbyePreview)} i18n={i18n}>
      <AuthEmailHeading>{t(miscMsgs.orgGoodbyeHeadline)}</AuthEmailHeading>
      <AuthEmailParagraph>{greeting}</AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(miscMsgs.orgGoodbyeBody1, { organizationName })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>{t(miscMsgs.orgGoodbyeBody2)}</AuthEmailParagraph>
      <AuthEmailParagraph>{t(miscMsgs.orgGoodbyeBody3)}</AuthEmailParagraph>
      <AuthEmailButton
        href={`mailto:${SUPPORT_EMAIL}`}
        label={t(miscMsgs.orgGoodbyeCtaSupport)}
      />
      <EmailSecondaryCallToAction
        href={FOUNDER_CALL_URL}
        label={t(miscMsgs.orgGoodbyeCtaCall)}
      />
      <AuthEmailParagraph>{t(miscMsgs.orgGoodbyeClosing)}</AuthEmailParagraph>
    </AuthEmailLayout>
  );
};

export default OrganizationDeletedGoodbye;
