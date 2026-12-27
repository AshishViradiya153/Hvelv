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
  intervalLabel: string;
  billingUrl: string;
}

function SubscriptionActivatedMail({
  i18n,
  orgName,
  planName,
  intervalLabel,
  billingUrl,
}: Props) {
  const t = msgTr(i18n);

  return (
    <AuthEmailLayout preview={t(billingMsgs.activatedPreview)} i18n={i18n}>
      <AuthEmailHeading>
        {t(billingMsgs.activatedHeadline, { planName })}
      </AuthEmailHeading>
      <AuthEmailParagraph>
        {t(billingMsgs.activatedBody1, { orgName, planName, intervalLabel })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>{t(billingMsgs.activatedBody2)}</AuthEmailParagraph>
      <AuthEmailButton
        href={billingUrl}
        label={t(billingMsgs.manageBillingCta)}
      />
      <AuthEmailParagraph>{t(billingMsgs.activatedClosing)}</AuthEmailParagraph>
    </AuthEmailLayout>
  );
}

export default SubscriptionActivatedMail;
