import type { I18n } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { notifyMsgs } from "../lib/notifyMessages";
import { EmailHighlightBlock } from "../primitives/index";
import {
  AuthEmailButton,
  AuthEmailFootnote,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface AnswerNotificationProps {
  i18n: I18n;
  question: string;
  answer: string;
  dataroomName: string;
  organizationName: string;
  viewLink: string;
}

const AnsweredQuestionNotice = ({
  i18n,
  question,
  answer,
  dataroomName,
  organizationName,
  viewLink,
}: AnswerNotificationProps) => {
  const t = msgTr(i18n);

  return (
    <AuthEmailLayout preview={t(notifyMsgs.qaAnsweredPreview)} i18n={i18n}>
      <AuthEmailHeading>{t(notifyMsgs.qaAnsweredHeadline)}</AuthEmailHeading>
      <AuthEmailParagraph>
        {t(notifyMsgs.qaAnsweredIntro, { dataroomName, organizationName })}
      </AuthEmailParagraph>
      <EmailHighlightBlock
        label={t(notifyMsgs.qaAnsweredYourQuestion)}
        content={question}
      />
      <EmailHighlightBlock
        label={t(notifyMsgs.qaAnsweredAnswer)}
        content={answer}
      />
      <AuthEmailButton href={viewLink} label={t(notifyMsgs.qaAnsweredCta)} />
      <AuthEmailFootnote>{t(notifyMsgs.qaAnsweredFootnote)}</AuthEmailFootnote>
    </AuthEmailLayout>
  );
};

export default AnsweredQuestionNotice;
