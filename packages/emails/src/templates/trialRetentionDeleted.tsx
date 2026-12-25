import type { I18n } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { trialMsgs } from "../lib/trialMessages";
import {
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface Props {
  i18n: I18n;
  userName: string | null;
  organizationName: string;
}

function TrialRetentionDeletedMail({
  i18n,
  userName,
  organizationName,
}: Props) {
  const t = msgTr(i18n);
  const greeting = userName
    ? t(trialMsgs.greeting, { name: userName })
    : t(trialMsgs.greetingFallback);

  return (
    <AuthEmailLayout preview={t(trialMsgs.retentionDeletedPreview)} i18n={i18n}>
      <AuthEmailHeading>
        {t(trialMsgs.retentionDeletedHeadline)}
      </AuthEmailHeading>
      <AuthEmailParagraph>{greeting}</AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(trialMsgs.retentionDeletedBody1, { organizationName })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(trialMsgs.retentionDeletedBody2)}
      </AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(trialMsgs.retentionDeletedClosing)}
      </AuthEmailParagraph>
    </AuthEmailLayout>
  );
}

export default TrialRetentionDeletedMail;
