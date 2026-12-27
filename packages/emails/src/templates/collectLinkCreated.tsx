import type { I18n } from "@lingui/core";

import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { formatDateTime } from "../lib/dates";
import { notifyMsgs } from "../lib/notifyMessages";
import {
  AuthEmailButton,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

type Props = {
  i18n: I18n;
  linkName: string;
  organizationName: string;
  manageLink: string;
  manageUrl?: string | undefined;
  createdAt: Date;
  timeZone?: string | undefined;
  hour12?: boolean | undefined;
};

export default function CollectLinkCreated({
  i18n,
  linkName,
  organizationName,
  manageLink,
  manageUrl,
  createdAt,
  timeZone = "UTC",
  hour12 = true,
}: Props) {
  const tr = msgTr(i18n);
  const at = formatDateTime(
    createdAt,
    i18n.locale as AppLocale,
    timeZone,
    hour12,
  );

  const title = tr(notifyMsgs.collectCreatedTitle);
  const body = tr(notifyMsgs.collectCreatedBody, {
    linkName,
    organizationName,
  });
  const ctaLabel = tr(notifyMsgs.collectCreatedCta);

  return (
    <AuthEmailLayout preview={title} i18n={i18n} manageUrl={manageUrl}>
      <AuthEmailHeading>{title}</AuthEmailHeading>
      <AuthEmailParagraph>{body}</AuthEmailParagraph>
      <AuthEmailParagraph>
        {i18n._(notifyMsgs.collectCreatedAt)} <strong>{at}</strong>
      </AuthEmailParagraph>
      <AuthEmailButton href={manageLink} label={ctaLabel} />
    </AuthEmailLayout>
  );
}
