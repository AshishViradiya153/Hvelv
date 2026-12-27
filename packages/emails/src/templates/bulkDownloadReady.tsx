import type { I18n } from "@lingui/core";

import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { formatShortDate } from "../lib/dates";
import { miscMsgs } from "../lib/miscMessages";
import {
  AuthEmailButton,
  AuthEmailFallbackLink,
  AuthEmailFootnote,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface BulkDownloadReadyProps {
  i18n: I18n;
  exportTitle: string;
  downloadsUrl: string;
  expiresAt?: Date | null | undefined;
  timeZone?: string | undefined;
}

const BulkDownloadReady = ({
  i18n,
  exportTitle,
  downloadsUrl,
  expiresAt,
  timeZone,
}: BulkDownloadReadyProps) => {
  const t = msgTr(i18n);
  const expiresOn = expiresAt
    ? formatShortDate(expiresAt, i18n.locale as AppLocale, timeZone ?? "UTC")
    : null;

  return (
    <AuthEmailLayout
      preview={t(miscMsgs.bulkReadyPreview, { exportTitle })}
      i18n={i18n}
    >
      <AuthEmailHeading>{t(miscMsgs.bulkReadyHeadline)}</AuthEmailHeading>
      <AuthEmailParagraph>
        {t(miscMsgs.bulkReadyBody, { exportTitle })}
      </AuthEmailParagraph>
      <AuthEmailParagraph>
        {expiresOn
          ? t(miscMsgs.bulkReadyExpiry, { expiresOn })
          : t(miscMsgs.bulkReadyExpiryFallback)}
      </AuthEmailParagraph>
      <AuthEmailButton href={downloadsUrl} label={t(miscMsgs.bulkReadyCta)} />
      <AuthEmailFallbackLink url={downloadsUrl} i18n={i18n} />
      <AuthEmailFootnote>{t(miscMsgs.bulkReadyFootnote)}</AuthEmailFootnote>
    </AuthEmailLayout>
  );
};

export default BulkDownloadReady;
