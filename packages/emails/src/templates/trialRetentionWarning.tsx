import type { I18n } from "@lingui/core";

import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { formatShortDate } from "../lib/dates";
import { trialMsgs } from "../lib/trialMessages";
import {
  AuthEmailButton,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface Props {
  i18n: I18n;
  userName: string | null;
  organizationName: string;
  deleteAt: Date;
  timeZone: string;
  billingUrl: string;
}

function TrialRetentionWarningMail({
  i18n,
  userName,
  organizationName,
  deleteAt,
  timeZone,
  billingUrl,
}: Props) {
  const t = msgTr(i18n);
  const locale = i18n.locale as AppLocale;
  const deleteLabel = formatShortDate(deleteAt, locale, timeZone);
  const greeting = userName
    ? t(trialMsgs.greeting, { name: userName })
    : t(trialMsgs.greetingFallback);

  return (
    <AuthEmailLayout
      preview={t(trialMsgs.retentionWarningPreview, { deleteAt: deleteLabel })}
      i18n={i18n}
    >
      <AuthEmailHeading>
        {t(trialMsgs.retentionWarningHeadline)}
      </AuthEmailHeading>
      <AuthEmailParagraph>{greeting}</AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(trialMsgs.retentionWarningBody1, {
          organizationName,
          deleteAt: deleteLabel,
        })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(trialMsgs.retentionWarningBody2)}
      </AuthEmailParagraph>
      <AuthEmailButton
        href={billingUrl}
        label={t(trialMsgs.retentionWarningCta)}
      />
    </AuthEmailLayout>
  );
}

export default TrialRetentionWarningMail;
