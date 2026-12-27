import type { I18n } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { viewerMsgs } from "../lib/emailMessages";
import { EmailOtpCode } from "../primitives/index";
import {
  AuthEmailFootnote,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface OtpVerificationProps {
  i18n: I18n;
  code: string;
}

const OtpVerification = ({ i18n, code }: OtpVerificationProps) => {
  const t = msgTr(i18n);

  return (
    <AuthEmailLayout preview={t(viewerMsgs.otpPreview)} i18n={i18n}>
      <AuthEmailHeading>{t(viewerMsgs.otpHeadline)}</AuthEmailHeading>
      <AuthEmailParagraph>{t(viewerMsgs.otpBody)}</AuthEmailParagraph>
      <EmailOtpCode code={code} />
      <AuthEmailFootnote>{t(viewerMsgs.otpFootnote)}</AuthEmailFootnote>
    </AuthEmailLayout>
  );
};

export default OtpVerification;
