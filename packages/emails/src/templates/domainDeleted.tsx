import type { I18n } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { notifyMsgs } from "../lib/notifyMessages";
import {
  AuthEmailButton,
  AuthEmailFootnote,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface DomainDeletedProps {
  i18n: I18n;
  domain: string;
  domainSettingsUrl: string;
}

const DomainDeletedNotification = ({
  i18n,
  domain,
  domainSettingsUrl,
}: DomainDeletedProps) => {
  const t = msgTr(i18n);

  return (
    <AuthEmailLayout preview={t(notifyMsgs.domainDeletedPreview)} i18n={i18n}>
      <AuthEmailHeading>{t(notifyMsgs.domainDeletedHeadline)}</AuthEmailHeading>
      <AuthEmailParagraph>
        {t(notifyMsgs.domainDeletedBody, { domain })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(notifyMsgs.domainDeletedBody2)}
      </AuthEmailParagraph>
      <AuthEmailButton
        href={domainSettingsUrl}
        label={t(notifyMsgs.domainDeletedCta)}
      />
      <AuthEmailFootnote>
        {t(notifyMsgs.domainDeletedFootnote)}
      </AuthEmailFootnote>
    </AuthEmailLayout>
  );
};

export default DomainDeletedNotification;
