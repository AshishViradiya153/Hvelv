import type { I18n } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { miscMsgs } from "../lib/miscMessages";
import { notifyMsgs } from "../lib/notifyMessages";
import {
  AuthEmailButton,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface OwnershipTransferredProps {
  i18n: I18n;
  userName: string | null;
  organizationName: string;
  previousOwnerName: string | null;
  organizationUrl: string;
}

const OwnershipTransferred = ({
  i18n,
  userName,
  organizationName,
  previousOwnerName,
  organizationUrl,
}: OwnershipTransferredProps) => {
  const t = msgTr(i18n);
  const greeting = userName
    ? `${t(miscMsgs.ownershipGreeting)} ${userName},`
    : `${t(miscMsgs.ownershipGreeting)},`;
  const previousOwnerDisplay =
    previousOwnerName?.trim() || t(notifyMsgs.someone);

  return (
    <AuthEmailLayout
      preview={t(miscMsgs.ownershipTransferredPreview)}
      i18n={i18n}
    >
      <AuthEmailHeading>{t(miscMsgs.ownershipHeadline)}</AuthEmailHeading>
      <AuthEmailParagraph>{greeting}</AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(miscMsgs.ownershipTransferredBody1, {
          previousOwnerName: previousOwnerDisplay,
          organizationName,
        })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>
        {t(miscMsgs.ownershipTransferredBody2)}
      </AuthEmailParagraph>
      <AuthEmailButton
        href={organizationUrl}
        label={t(miscMsgs.ownershipTransferredCta)}
      />
    </AuthEmailLayout>
  );
};

export default OwnershipTransferred;
