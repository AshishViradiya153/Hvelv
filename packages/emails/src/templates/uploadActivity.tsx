import type { I18n } from "@lingui/core";

import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";
import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { formatDateTime } from "../lib/dates";
import { viewerLabel } from "../lib/emailConstants";
import { notifyMsgs as messages } from "../lib/notifyMessages";
import {
  AuthEmailButton,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

type UploadSource = "collect" | "dataroom";
type UploadActivityOperation = "create" | "replace" | "version" | "delete";

interface UploadActivityProps {
  i18n: I18n;
  source: UploadSource;
  documentCount: number;
  documentName?: string | undefined;
  documentNames?: string[] | undefined;
  linkName: string;
  dataroomName?: string | undefined;
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
  organizationName: string;
  manageLink: string;
  manageUrl?: string | undefined;
  occurredAt: Date;
  timeZone?: string | undefined;
  hour12?: boolean | undefined;
  operation?: UploadActivityOperation | undefined;
  requestTitle?: string | undefined;
}

const UploadActivity = ({
  i18n,
  source,
  documentCount,
  documentName,
  documentNames,
  linkName,
  dataroomName,
  viewerEmail,
  viewerName,
  organizationName,
  manageLink,
  manageUrl,
  occurredAt,
  timeZone = "UTC",
  hour12 = true,
  operation = "create",
  requestTitle,
}: UploadActivityProps) => {
  const tr = msgTr(i18n);
  const viewerLabelText = viewerLabel(
    viewerName,
    viewerEmail,
    tr(messages.someone),
  );
  const accessTime = formatDateTime(
    occurredAt,
    i18n.locale as AppLocale,
    timeZone,
    hour12,
  );
  const isSingle = documentCount === 1;
  const fallbackDocument = tr(messages.fallbackDocument);
  const fallbackRoom = tr(messages.fallbackDataroom);

  const requestLabel =
    source === "dataroom" ? requestTitle?.trim() || null : null;
  const title =
    requestLabel && operation === "create"
      ? tr(messages.requestSubmittedTitle)
      : source === "dataroom"
        ? tr(messages.dataroomUploadedTitle)
        : operation === "replace"
          ? tr(messages.collectReplacedTitle)
          : operation === "version"
            ? tr(messages.collectVersionTitle)
            : operation === "delete"
              ? tr(messages.collectDeletedTitle)
              : tr(messages.collectUploadedTitle);

  const callToActionLabel =
    source === "dataroom"
      ? tr(messages.dataroomUploadedCta)
      : tr(messages.collectUploadedCta);

  let body: string;
  if (requestLabel && operation === "create") {
    const room = dataroomName?.trim() || fallbackRoom;
    body = isSingle
      ? tr(messages.requestSubmittedBody, {
          viewerLabelText,
          documentName: documentName ?? fallbackDocument,
          requestTitle: requestLabel,
          dataroomName: room,
          linkName,
          organizationName,
        })
      : tr(messages.submittedBodyMany, {
          viewerLabelText,
          documentCount,
          requestTitle: requestLabel,
          dataroomName: room,
          linkName,
          organizationName,
        });
  } else if (source === "dataroom") {
    const room = dataroomName?.trim() || fallbackRoom;
    body = isSingle
      ? tr(messages.dataroomUploadedBody, {
          viewerLabelText,
          documentName: documentName ?? fallbackDocument,
          dataroomName: room,
          linkName,
          organizationName,
        })
      : tr(messages.dataroomUploadedBodyMany, {
          viewerLabelText,
          documentCount,
          dataroomName: room,
          linkName,
          organizationName,
        });
  } else if (operation === "replace") {
    body = isSingle
      ? tr(messages.collectReplacedBody, {
          viewerLabelText,
          documentName: documentName ?? fallbackDocument,
          linkName,
          organizationName,
        })
      : tr(messages.collectReplacedBodyMany, {
          viewerLabelText,
          documentCount,
          linkName,
          organizationName,
        });
  } else if (operation === "version") {
    body = isSingle
      ? tr(messages.collectVersionBody, {
          viewerLabelText,
          documentName: documentName ?? fallbackDocument,
          linkName,
          organizationName,
        })
      : tr(messages.collectVersionBodyMany, {
          viewerLabelText,
          documentCount,
          linkName,
          organizationName,
        });
  } else if (operation === "delete") {
    body = isSingle
      ? tr(messages.collectDeletedBody, {
          viewerLabelText,
          documentName: documentName ?? fallbackDocument,
          linkName,
          organizationName,
        })
      : tr(messages.collectDeletedBodyMany, {
          viewerLabelText,
          documentCount,
          linkName,
          organizationName,
        });
  } else {
    body = isSingle
      ? tr(messages.collectUploadedBody, {
          viewerLabelText,
          documentName: documentName ?? fallbackDocument,
          linkName,
          organizationName,
        })
      : tr(messages.collectUploadedBodyMany, {
          viewerLabelText,
          documentCount,
          linkName,
          organizationName,
        });
  }

  const names = (documentNames ?? [])
    .flatMap((v) => {
      const trimmed = v.trim();
      return trimmed ? [trimmed] : [];
    })
    .slice(0, 10);
  const more = Math.max(0, documentCount - names.length);

  const timeLabel =
    operation === "delete"
      ? tr(messages.collectRemovedAt)
      : operation === "replace" || operation === "version"
        ? tr(messages.collectUpdatedAt)
        : tr(messages.collectUploadedAt);

  return (
    <AuthEmailLayout preview={title} i18n={i18n} manageUrl={manageUrl}>
      <AuthEmailHeading>{title}</AuthEmailHeading>
      <AuthEmailParagraph>{body}</AuthEmailParagraph>
      {!isSingle && names.length > 0 ? (
        <AuthEmailParagraph>
          {tr(messages.collectDocumentsLabel)}
          <br />
          {names.map((n, index) => (
            <span key={`${index}-${n}`}>
              {"• "}
              {n}
              <br />
            </span>
          ))}
          {more > 0 ? tr(messages.uploadMore, { more }) : null}
        </AuthEmailParagraph>
      ) : null}
      <AuthEmailParagraph>
        {timeLabel} <strong>{accessTime}</strong>
      </AuthEmailParagraph>
      <AuthEmailButton href={manageLink} label={callToActionLabel} />
    </AuthEmailLayout>
  );
};

export default UploadActivity;
