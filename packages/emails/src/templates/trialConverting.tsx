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
  planName: string;
  days: number;
  endsAt: Date;
  timeZone: string;
  billingUrl: string;
}

function TrialConvertingMail({
  i18n,
  userName,
  organizationName,
  planName,
  days,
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
    <AuthEmailLayout preview={t(trialMsgs.convertingPreview)} i18n={i18n}>
      <AuthEmailHeading>
        {t(trialMsgs.convertingHeadline, { planName, days })}
      </AuthEmailHeading>
      <AuthEmailParagraph>{greeting}</AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(trialMsgs.convertingBody1, {
          organizationName,
          trialEndsAt: endsLabel,
        })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(trialMsgs.convertingBody2, { planName })}
      </AuthEmailParagraph>
      <AuthEmailButton href={billingUrl} label={t(trialMsgs.convertingCta)} />
    </AuthEmailLayout>
  );
}

export default TrialConvertingMail;
