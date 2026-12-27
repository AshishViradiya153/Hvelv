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

function PlanChangedMail({
  i18n,
  orgName,
  planName,
  intervalLabel,
  billingUrl,
}: Props) {
  const t = msgTr(i18n);

  return (
    <AuthEmailLayout preview={t(billingMsgs.planChangedPreview)} i18n={i18n}>
      <AuthEmailHeading>
        {t(billingMsgs.planChangedHeadline, { planName })}
      </AuthEmailHeading>
      <AuthEmailParagraph>
        {t(billingMsgs.planChangedBody, { orgName, planName, intervalLabel })}
      </AuthEmailParagraph>
      <AuthEmailButton
        href={billingUrl}
        label={t(billingMsgs.viewBillingCta)}
      />
      <AuthEmailParagraph>
        {t(billingMsgs.planChangedClosing)}
      </AuthEmailParagraph>
    </AuthEmailLayout>
  );
}

export default PlanChangedMail;
