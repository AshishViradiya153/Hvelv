import type { I18n } from "@lingui/core";

import { TRIAL_RETENTION_DAYS } from "@hvelv/shared/lib/billing";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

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
  userName: string | null;
  organizationName: string;
  planName: string;
  url: string;
}

function TrialEndedMail({
  i18n,
  userName,
  organizationName,
  planName,
  url,
}: Props) {
  const t = msgTr(i18n);
  const greeting = userName
    ? t(trialMsgs.greeting, { name: userName })
    : t(trialMsgs.greetingFallback);

  return (
    <AuthEmailLayout
      preview={t(trialMsgs.endedPreview, {
        retentionDays: TRIAL_RETENTION_DAYS,
      })}
      i18n={i18n}
    >
      <AuthEmailHeading>
        {t(trialMsgs.endedHeadline, { planName })}
      </AuthEmailHeading>
      <AuthEmailParagraph>{greeting}</AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(trialMsgs.endedBody1, { organizationName })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(trialMsgs.endedBody2, { retentionDays: TRIAL_RETENTION_DAYS })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>
        <strong>{t(trialMsgs.endedHelpTitle)}</strong>
        <br />
        {t(trialMsgs.endedHelpBody)}
      </AuthEmailParagraph>
      <AuthEmailButton href={url} label={t(trialMsgs.endedCta)} />
      <AuthEmailButton
        href={FOUNDER_CALL_URL}
        label={t(trialMsgs.founderCallCta)}
      />
      <AuthEmailParagraph>{t(trialMsgs.endedClosing)}</AuthEmailParagraph>
    </AuthEmailLayout>
  );
}

export default TrialEndedMail;
