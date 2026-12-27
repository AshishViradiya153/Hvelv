import type { I18n } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { notifyMsgs } from "../lib/notifyMessages";
import { EmailHighlightBlock } from "../primitives/index";
import {
  AuthEmailButton,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface NewQuestionNoticeProps {
  i18n: I18n;
  question: string;
  viewerEmail: string | null;
  dataroomName: string;
  organizationName: string;
  qaPageLink: string;
  manageUrl?: string | undefined;
}

const NewQuestionNotice = ({
  i18n,
  question,
  viewerEmail,
  dataroomName,
  organizationName,
  qaPageLink,
  manageUrl,
}: NewQuestionNoticeProps) => {
  const t = msgTr(i18n);

  return (
    <AuthEmailLayout
      preview={t(notifyMsgs.qaNewPreview)}
      i18n={i18n}
      manageUrl={manageUrl}
    >
      <AuthEmailHeading>{t(notifyMsgs.qaNewHeadline)}</AuthEmailHeading>
      <AuthEmailParagraph>
        {t(notifyMsgs.qaNewIntro, { dataroomName, organizationName })}
      </AuthEmailParagraph>
      <EmailHighlightBlock
        label={t(notifyMsgs.qaNewQuestionLabel)}
        content={question}
        meta={
          viewerEmail ? `${t(notifyMsgs.qaNewFrom)} ${viewerEmail}` : undefined
        }
      />
      <AuthEmailButton href={qaPageLink} label={t(notifyMsgs.qaNewCta)} />
    </AuthEmailLayout>
  );
};

export default NewQuestionNotice;
