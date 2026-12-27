import type { I18n } from "@lingui/core";

import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { billingMsgs } from "../lib/billingMessages";
import { formatShortDate } from "../lib/dates";
import { trialMsgs as tm } from "../lib/trialMessages";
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
  periodEnd: Date;
  timeZone: string;
  billingUrl: string;
}

function SubscriptionRenewingMail({
  i18n,
  userName,
  organizationName,
  planName,
  periodEnd,
  timeZone,
  billingUrl,
}: Props) {
  const t = msgTr(i18n);
  const locale = i18n.locale as AppLocale;
  const periodLabel = formatShortDate(periodEnd, locale, timeZone);
  const greeting = userName
    ? t(tm.greeting, { name: userName })
    : t(tm.greetingFallback);

  return (
    <AuthEmailLayout preview={t(billingMsgs.renewalPreview)} i18n={i18n}>
      <AuthEmailHeading>
        {t(billingMsgs.renewalHeadline, { planName, periodEnd: periodLabel })}
      </AuthEmailHeading>
      <AuthEmailParagraph>{greeting}</AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(billingMsgs.renewalBody, {
          planName,
          orgName: organizationName,
          periodEnd: periodLabel,
        })}
      </AuthEmailParagraph>
      <AuthEmailButton href={billingUrl} label={t(billingMsgs.renewalCta)} />
    </AuthEmailLayout>
  );
}

export default SubscriptionRenewingMail;
