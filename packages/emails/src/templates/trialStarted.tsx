import type { I18n } from "@lingui/core";

import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { formatShortDate } from "../lib/dates";
import { FOUNDER_CALL_URL } from "../lib/emailConstants";
import { trialMsgs } from "../lib/trialMessages";
import {
  AuthEmailButton,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface Props {
  i18n: I18n;
  planName: string;
  days: number;
  endsAt: Date;
  timeZone: string;
  url: string;
}

function TrialStartedMail({
  i18n,
  planName,
  days,
  endsAt,
  timeZone,
  url,
}: Props) {
  const t = msgTr(i18n);
  const locale = i18n.locale as AppLocale;
  const endsLabel = formatShortDate(endsAt, locale, timeZone);

  return (
    <AuthEmailLayout
      preview={t(trialMsgs.startedPreview, { trialDays: days })}
      i18n={i18n}
    >
      <AuthEmailHeading>
        {t(trialMsgs.startedHeadline, { planName })}
      </AuthEmailHeading>
      <AuthEmailParagraph>
        {t(trialMsgs.startedBody1, { planName, trialDays: days })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(trialMsgs.startedBody2, { trialEndsAt: endsLabel })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>
        <strong>{t(trialMsgs.startedHelpTitle)}</strong>
        <br />
        {t(trialMsgs.startedHelpBody)}
      </AuthEmailParagraph>
      <AuthEmailButton href={url} label={t(trialMsgs.workspaceCta)} />
      <AuthEmailButton
        href={FOUNDER_CALL_URL}
        label={t(trialMsgs.founderCallCta)}
      />
      <AuthEmailParagraph>{t(trialMsgs.startedClosing)}</AuthEmailParagraph>
    </AuthEmailLayout>
  );
}

export default TrialStartedMail;
