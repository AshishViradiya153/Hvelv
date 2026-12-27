import type { I18n } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { miscMsgs } from "../lib/miscMessages";
import {
  AuthEmailButton,
  AuthEmailFallbackLink,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface BulkDownloadFailedProps {
  i18n: I18n;
  exportTitle: string;
  downloadsUrl: string;
}

const BulkDownloadFailed = ({
  i18n,
  exportTitle,
  downloadsUrl,
}: BulkDownloadFailedProps) => {
  const t = msgTr(i18n);

  return (
    <AuthEmailLayout
      preview={t(miscMsgs.bulkFailedPreview, { exportTitle })}
      i18n={i18n}
    >
      <AuthEmailHeading>{t(miscMsgs.bulkFailedHeadline)}</AuthEmailHeading>
      <AuthEmailParagraph>
        {t(miscMsgs.bulkFailedBody, { exportTitle })}
      </AuthEmailParagraph>
      <AuthEmailButton href={downloadsUrl} label={t(miscMsgs.bulkFailedCta)} />
      <AuthEmailFallbackLink url={downloadsUrl} i18n={i18n} />
    </AuthEmailLayout>
  );
};

export default BulkDownloadFailed;
