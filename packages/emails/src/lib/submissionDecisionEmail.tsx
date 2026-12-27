import type { I18n } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { EmailHighlightBlock } from "../primitives/index";
import {
  AuthEmailFootnote,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "../templates/authEmailLayout";
import { notifyMsgs } from "./notifyMessages";

interface SubmissionDecisionProps {
  i18n: I18n;
  approved: boolean;
  requestTitle: string;
  dataroomName: string;
  organizationName: string;
}

/** Transactional decision notice for an external file-request submitter. */
const SubmissionDecision = ({
  i18n,
  approved,
  requestTitle,
  dataroomName,
  organizationName,
}: SubmissionDecisionProps) => {
  const t = msgTr(i18n);

  return (
    <AuthEmailLayout
      preview={
        approved
          ? t(notifyMsgs.submissionApprovedPreview)
          : t(notifyMsgs.submissionRejectedPreview)
      }
      i18n={i18n}
    >
      <AuthEmailHeading>
        {approved
          ? t(notifyMsgs.submissionApprovedHeadline)
          : t(notifyMsgs.submissionRejectedHeadline)}
      </AuthEmailHeading>
      <AuthEmailParagraph>
        {approved
          ? t(notifyMsgs.submissionApprovedIntro, {
              requestTitle,
              dataroomName,
              organizationName,
            })
          : t(notifyMsgs.submissionRejectedIntro, {
              requestTitle,
              dataroomName,
              organizationName,
            })}
      </AuthEmailParagraph>
      <EmailHighlightBlock
        label={t(notifyMsgs.requestSubmittedTitle)}
        content={requestTitle}
      />
      <AuthEmailFootnote>
        {t(notifyMsgs.submissionDecisionFootnote)}
      </AuthEmailFootnote>
    </AuthEmailLayout>
  );
};

export default SubmissionDecision;
