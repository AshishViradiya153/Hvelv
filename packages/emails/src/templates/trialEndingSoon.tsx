import type { I18n } from "@lingui/core";

import { TRIAL_RETENTION_DAYS } from "@hvelv/shared/lib/billing";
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
  endsAt: Date;
  timeZone: string;
  billingUrl: string;
}

function TrialEndingSoonMail({
  i18n,
  userName,
  organizationName,
  endsAt,
  timeZone,
  billingUrl,
}: Props) {
  const t = msgTr(i18n);
  const locale = i18n.locale as AppLocale;
  const endsLabel = formatShortDate(endsAt, locale, timeZone);
  const greeting = userName
    ? t(trialMsgs.greeting, { name: userName })
    : t(trialMsgs.greetingFallback);

  return (
    <AuthEmailLayout preview={t(trialMsgs.endingSoonPreview)} i18n={i18n}>
      <AuthEmailHeading>{t(trialMsgs.endingSoonHeadline)}</AuthEmailHeading>
      <AuthEmailParagraph>{greeting}</AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(trialMsgs.endingSoonBody1, {
          organizationName,
          trialEndsAt: endsLabel,
        })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>{t(trialMsgs.endingSoonBody2)}</AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(trialMsgs.endingSoonBody3, { retentionDays: TRIAL_RETENTION_DAYS })}
      </AuthEmailParagraph>
      <AuthEmailButton href={billingUrl} label={t(trialMsgs.endingSoonCta)} />
    </AuthEmailLayout>
  );
}

export default TrialEndingSoonMail;
