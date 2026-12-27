import type { I18n } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { notifyMsgs } from "../lib/notifyMessages";
import {
  AuthEmailButton,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface DomainInvalidProps {
  i18n: I18n;
  domain: string;
  domainSettingsUrl: string;
  invalidDays: number;
  reminderKind: "first" | "last";
  daysUntilRemoval?: number | undefined;
}

const DomainInvalidNotification = ({
  i18n,
  domain,
  domainSettingsUrl,
  invalidDays,
  reminderKind,
  daysUntilRemoval,
}: DomainInvalidProps) => {
  const t = msgTr(i18n);

  const reminderText =
    reminderKind === "first" && daysUntilRemoval != null
      ? t(notifyMsgs.domainInvalidReminderFirst, { daysUntilRemoval })
      : t(notifyMsgs.domainInvalidReminderLast);

  return (
    <AuthEmailLayout preview={t(notifyMsgs.domainInvalidPreview)} i18n={i18n}>
      <AuthEmailHeading>{t(notifyMsgs.domainInvalidHeadline)}</AuthEmailHeading>
      <AuthEmailParagraph>
        {t(notifyMsgs.domainInvalidBody, { domain, invalidDays })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(notifyMsgs.domainInvalidBody2)}
      </AuthEmailParagraph>
      <AuthEmailButton
        href={domainSettingsUrl}
        label={t(notifyMsgs.domainInvalidCta)}
      />
      <AuthEmailParagraph>
        {t(notifyMsgs.domainInvalidDeleteHint)} {reminderText}
      </AuthEmailParagraph>
    </AuthEmailLayout>
  );
};

export default DomainInvalidNotification;
