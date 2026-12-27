import type { I18n } from "@lingui/core";

import { authMsgs } from "../lib/authMessages";
import {
  AuthEmailButton,
  AuthEmailFootnote,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface ExistingUserSignupProps {
  i18n: I18n;
  logInUrl: string;
}

export default function ExistingUserSignUpNotice({
  i18n,
  logInUrl,
}: ExistingUserSignupProps) {
  return (
    <AuthEmailLayout preview={i18n._(authMsgs.existingUserPreview)} i18n={i18n}>
      <AuthEmailHeading>
        {i18n._(authMsgs.existingUserHeadline)}
      </AuthEmailHeading>
      <AuthEmailParagraph>
        {i18n._(authMsgs.existingUserBody1)}
      </AuthEmailParagraph>
      <AuthEmailParagraph>
        {i18n._(authMsgs.existingUserBody2)}
      </AuthEmailParagraph>
      <AuthEmailButton
        href={logInUrl}
        label={i18n._(authMsgs.existingUserCta)}
      />
      <AuthEmailFootnote>
        {i18n._(authMsgs.existingUserFootnote)}
      </AuthEmailFootnote>
    </AuthEmailLayout>
  );
}
