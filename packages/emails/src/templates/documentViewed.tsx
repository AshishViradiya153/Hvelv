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

interface DocumentViewedProps {
  i18n: I18n;
  notificationType: "document" | "dataroom" | "document_from_dataroom";
  documentName: string;
  dataroomName?: string | undefined;
  linkName: string;
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
  organizationName: string;
  viewLink: string;
  manageUrl?: string | undefined;
  viewedAt: Date;
  timeZone?: string | undefined;
  hour12?: boolean | undefined;
}

const DocumentViewedNotification = ({
  i18n,
  notificationType,
  documentName,
  dataroomName,
  linkName,
  viewerEmail,
  viewerName,
  organizationName,
  viewLink,
  manageUrl,
  viewedAt,
  timeZone = "UTC",
  hour12 = true,
}: DocumentViewedProps) => {
  const tr = msgTr(i18n);
  const viewerLabelText = viewerLabel(
    viewerName,
    viewerEmail,
    tr(notifyMsgs.someone),
  );
  const accessTime = formatDateTime(
    viewedAt,
    i18n.locale as AppLocale,
    timeZone,
    hour12,
  );

  const title =
    notificationType === "document_from_dataroom"
      ? tr(notifyMsgs.docViewedTitleDataroomDoc)
      : notificationType === "dataroom"
        ? tr(notifyMsgs.docViewedTitleDataroom)
        : tr(notifyMsgs.docViewedTitleDocument);

  const ctaLabel =
    notificationType === "document"
      ? tr(notifyMsgs.docViewedCtaDocument)
      : tr(notifyMsgs.docViewedCtaDataroom);

  const body =
    notificationType === "document_from_dataroom"
      ? tr(notifyMsgs.docViewedBodyFromDataroom, {
          viewerLabelText,
          documentName,
          dataroomName: dataroomName ?? "",
          linkName,
          organizationName,
        })
      : notificationType === "dataroom"
        ? tr(notifyMsgs.docViewedBodyDataroom, {
            viewerLabelText,
            dataroomName: dataroomName ?? "",
            linkName,
            organizationName,
          })
        : tr(notifyMsgs.docViewedBodyDocument, {
            viewerLabelText,
            documentName,
            linkName,
            organizationName,
          });

  const preview =
    notificationType === "dataroom"
      ? tr(notifyMsgs.docViewedPreviewDataroom, {
          viewerLabelText,
          dataroomName: dataroomName ?? "",
        })
      : tr(notifyMsgs.docViewedPreviewDocument, {
          viewerLabelText,
          documentName,
        });

  return (
    <AuthEmailLayout preview={preview} i18n={i18n} manageUrl={manageUrl}>
      <AuthEmailHeading>{title}</AuthEmailHeading>
      <AuthEmailParagraph>{body}</AuthEmailParagraph>
      <AuthEmailParagraph>
        {tr(notifyMsgs.docViewedAt)} <strong>{accessTime}</strong>
      </AuthEmailParagraph>
      <AuthEmailButton href={viewLink} label={ctaLabel} />
    </AuthEmailLayout>
  );
};

export default DocumentViewedNotification;
