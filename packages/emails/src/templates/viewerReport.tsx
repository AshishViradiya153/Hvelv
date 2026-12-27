import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Text } from "react-email";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import {
  EmailDetailPanel,
  EmailDetailRow,
  EmailSectionLabel,
} from "../primitives/index";
import { emailBaseTextStyle, emailTheme } from "../theme/email-theme";
import {
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface ViewerReportEmailProps {
  i18n: I18n;
  reportId: string;
  reasonLabel: string;
  message?: string | undefined;
  viewerEmail?: string | undefined;
  viewerId?: string | undefined;
  organizationName: string;
  organizationId: string;
  linkName: string;
  linkId: string;
  viewId?: string | undefined;
  documentId?: string | undefined;
  dataroomId?: string | undefined;
  pagePath?: string | undefined;
  submittedAt: string;
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
}

export default function ViewerReportEmail({
  i18n,
  reportId,
  reasonLabel,
  message,
  viewerEmail,
  viewerId,
  organizationName,
  organizationId,
  linkName,
  linkId,
  viewId,
  documentId,
  dataroomId,
  pagePath,
  submittedAt,
  ipAddress,
  userAgent,
}: ViewerReportEmailProps) {
  const tr = msgTr(i18n);
  const notProvidedLabel = tr(msg`(not provided)`);
  const noneLabel = tr(msg`(none)`);
  const notAvailableLabel = tr(msg`(not available)`);
  const noMessageProvidedLabel = tr(msg`(no message provided)`);
  return (
    <AuthEmailLayout i18n={i18n} preview={tr(msg`Viewer report`)}>
      <AuthEmailHeading>{tr(msg`Viewer report`)}</AuthEmailHeading>
      <AuthEmailParagraph>
        {tr(msg`A viewer submitted a report from a shared link.`)}
      </AuthEmailParagraph>

      <EmailDetailPanel>
        <EmailSectionLabel>{tr(msg`Report`)}</EmailSectionLabel>
        <EmailDetailRow label={tr(msg`Report id:`)} value={reportId} />
        <EmailDetailRow label={tr(msg`Reason:`)} value={reasonLabel} />
        <EmailDetailRow label={tr(msg`Submitted:`)} value={submittedAt} />
        <EmailDetailRow
          label={tr(msg`Viewer email:`)}
          value={viewerEmail || notProvidedLabel}
        />
        <EmailDetailRow
          label={tr(msg`Viewer id:`)}
          value={viewerId || noneLabel}
        />
      </EmailDetailPanel>

      <EmailSectionLabel>{tr(msg`Message`)}</EmailSectionLabel>
      <Text
        style={{
          ...emailBaseTextStyle,
          color: emailTheme.font.colors.primary,
          fontSize: emailTheme.font.size.lg,
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
          margin: "0 0 16px 0",
        }}
      >
        {message?.trim() || noMessageProvidedLabel}
      </Text>

      <EmailDetailPanel>
        <EmailSectionLabel>{tr(msg`Context`)}</EmailSectionLabel>
        <EmailDetailRow
          label={tr(msg`Organization:`)}
          value={`${organizationName} (${organizationId})`}
        />
        <EmailDetailRow
          label={tr(msg`Link:`)}
          value={`${linkName} (${linkId})`}
        />
        <EmailDetailRow label={tr(msg`View:`)} value={viewId || noneLabel} />
        <EmailDetailRow
          label={tr(msg`Document:`)}
          value={documentId || noneLabel}
        />
        <EmailDetailRow
          label={tr(msg`Dataroom:`)}
          value={dataroomId || noneLabel}
        />
        <EmailDetailRow
          label={tr(msg`Page:`)}
          value={pagePath || notProvidedLabel}
        />
      </EmailDetailPanel>

      <EmailDetailPanel>
        <EmailSectionLabel>{tr(msg`Technical`)}</EmailSectionLabel>
        <EmailDetailRow
          label={tr(msg`IP:`)}
          value={ipAddress || notAvailableLabel}
        />
        <EmailDetailRow
          label={tr(msg`User agent:`)}
          value={userAgent || notAvailableLabel}
        />
      </EmailDetailPanel>
    </AuthEmailLayout>
  );
}
