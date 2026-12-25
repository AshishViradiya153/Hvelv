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
  billingUrl: string;
}

function PaymentRecoveredMail({ i18n, orgName, planName, billingUrl }: Props) {
  const t = msgTr(i18n);

  return (
    <AuthEmailLayout
      preview={t(billingMsgs.paymentRecoveredPreview)}
      i18n={i18n}
    >
      <AuthEmailHeading>
        {t(billingMsgs.paymentRecoveredHeadline)}
      </AuthEmailHeading>
      <AuthEmailParagraph>
        {t(billingMsgs.paymentRecoveredBody, { orgName, planName })}
      </AuthEmailParagraph>
      <AuthEmailButton
        href={billingUrl}
        label={t(billingMsgs.viewBillingCta)}
      />
      <AuthEmailParagraph>
        {t(billingMsgs.paymentRecoveredClosing)}
      </AuthEmailParagraph>
    </AuthEmailLayout>
  );
}

export default PaymentRecoveredMail;
