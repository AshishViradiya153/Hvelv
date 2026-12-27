import type { I18n } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { billingMsgs } from "../lib/billingMessages";
import {
  AuthEmailButton,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface Props {
  i18n: I18n;
  orgName: string;
  planName: string;
  periodEnd: string;
  billingUrl: string;
}

function CancelScheduledMail({
  i18n,
  orgName,
  planName,
  periodEnd,
  billingUrl,
}: Props) {
  const t = msgTr(i18n);

  return (
    <AuthEmailLayout
      preview={t(billingMsgs.cancelScheduledPreview)}
      i18n={i18n}
    >
      <AuthEmailHeading>
        {t(billingMsgs.cancelScheduledHeadline, { planName })}
      </AuthEmailHeading>
      <AuthEmailParagraph>
        {t(billingMsgs.cancelScheduledBody, { orgName, periodEnd })}
      </AuthEmailParagraph>
      <AuthEmailButton
        href={billingUrl}
        label={t(billingMsgs.manageBillingCta)}
      />
      <AuthEmailParagraph>
        {t(billingMsgs.cancelScheduledClosing)}
      </AuthEmailParagraph>
    </AuthEmailLayout>
  );
}

export default CancelScheduledMail;
