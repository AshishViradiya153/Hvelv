import type { I18n } from "@lingui/core";

import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { formatDateTime } from "../lib/dates";
import { notifyMsgs } from "../lib/notifyMessages";
import {
  EmailDetailPanel,
  EmailDetailRow,
  EmailSectionLabel,
} from "../primitives/index";
import {
  AuthEmailButton,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface AccessPolicyAlertProps {
  i18n: I18n;
  organizationName: string;
  linkName: string;
  attemptedEmail: string;
  attemptedAt: Date;
  reason: "ALLOW_LIST_MISS" | "BLOCK_LIST_HIT";
  linkUrl: string;
  timeZone?: string | undefined;
  hour12?: boolean | undefined;
}

const AccessPolicyAlert = ({
  i18n,
  organizationName,
  linkName,
  attemptedEmail,
  attemptedAt,
  reason,
  linkUrl,
  timeZone = "UTC",
  hour12 = true,
}: AccessPolicyAlertProps) => {
  const t = msgTr(i18n);
  const isBlock = reason === "BLOCK_LIST_HIT";
  const accessTime = formatDateTime(
    attemptedAt,
    i18n.locale as AppLocale,
    timeZone,
    hour12,
  );

  return (
    <AuthEmailLayout preview={t(notifyMsgs.accessPolicyPreview)} i18n={i18n}>
      <AuthEmailHeading>{t(notifyMsgs.accessPolicyHeadline)}</AuthEmailHeading>
      <AuthEmailParagraph>
        {t(notifyMsgs.accessPolicyIntro, { linkName, organizationName })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>
        <strong>{t(notifyMsgs.accessPolicyNoAction)}</strong>{" "}
        {t(notifyMsgs.accessPolicyNoDisclosure)}
      </AuthEmailParagraph>

      <EmailSectionLabel>{t(notifyMsgs.accessPolicySummary)}</EmailSectionLabel>
      <AuthEmailParagraph>
        {isBlock
          ? t(notifyMsgs.accessPolicyImpactBlock)
          : t(notifyMsgs.accessPolicyImpactAllow)}
      </AuthEmailParagraph>

      <EmailDetailPanel>
        <EmailSectionLabel>
          {t(notifyMsgs.accessPolicyDetails)}
        </EmailSectionLabel>
        <EmailDetailRow
          label={t(notifyMsgs.accessPolicyLink)}
          value={linkName}
        />
        <EmailDetailRow
          label={t(notifyMsgs.accessPolicyEmail)}
          value={attemptedEmail}
        />
        <EmailDetailRow
          label={t(notifyMsgs.accessPolicyReason)}
          value={
            isBlock
              ? t(notifyMsgs.accessPolicyReasonBlock)
              : t(notifyMsgs.accessPolicyReasonAllow)
          }
        />
        <EmailDetailRow
          label={t(notifyMsgs.accessPolicyTime)}
          value={accessTime}
        />
      </EmailDetailPanel>

      <AuthEmailButton href={linkUrl} label={t(notifyMsgs.accessPolicyCta)} />
      <AuthEmailParagraph>
        {t(notifyMsgs.accessPolicyCtaHelp)}
      </AuthEmailParagraph>
    </AuthEmailLayout>
  );
};

export default AccessPolicyAlert;
