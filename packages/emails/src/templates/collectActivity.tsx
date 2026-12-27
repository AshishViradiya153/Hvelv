import type { I18n } from "@lingui/core";

import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { formatDateTime } from "../lib/dates";
import { viewerLabel } from "../lib/emailConstants";
import { notifyMsgs } from "../lib/notifyMessages";
import {
  AuthEmailButton,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface CollectActivityProps {
  i18n: I18n;
  linkName: string;
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
  organizationName: string;
  manageLink: string;
  manageUrl?: string | undefined;
  occurredAt: Date;
  timeZone?: string | undefined;
  hour12?: boolean | undefined;
}

const CollectActivity = ({
  i18n,
  linkName,
  viewerEmail,
  viewerName,
  organizationName,
  manageLink,
  manageUrl,
  occurredAt,
  timeZone = "UTC",
  hour12 = true,
}: CollectActivityProps) => {
  const tr = msgTr(i18n);
  const viewerLabelText = viewerLabel(
    viewerName,
    viewerEmail,
    tr(notifyMsgs.someone),
  );
  const accessTime = formatDateTime(
    occurredAt,
    i18n.locale as AppLocale,
    timeZone,
    hour12,
  );

  const title = tr(notifyMsgs.collectOpenedTitle);
  const ctaLabel = tr(notifyMsgs.collectOpenedCta);
  const body = tr(notifyMsgs.collectOpenedBody, {
    viewerLabelText,
    linkName,
    organizationName,
  });

  return (
    <AuthEmailLayout preview={title} i18n={i18n} manageUrl={manageUrl}>
      <AuthEmailHeading>{title}</AuthEmailHeading>
      <AuthEmailParagraph>{body}</AuthEmailParagraph>
      <AuthEmailParagraph>
        {i18n._(notifyMsgs.collectOpenedAt)} <strong>{accessTime}</strong>
      </AuthEmailParagraph>
      <AuthEmailButton href={manageLink} label={ctaLabel} />
    </AuthEmailLayout>
  );
};

export default CollectActivity;
