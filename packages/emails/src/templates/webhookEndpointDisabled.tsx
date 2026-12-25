import type { I18n } from "@lingui/core";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { webhookMsgs } from "../lib/webhookMessages";
import {
  AuthEmailButton,
  AuthEmailHeading,
  AuthEmailLayout,
  AuthEmailParagraph,
} from "./authEmailLayout";

interface WebhookDisabledProps {
  i18n: I18n;
  targetUrl: string;
  failureCount: number;
  lastError: string | null;
  manageUrl: string;
}

const WebhookEndpointDisabled = ({
  i18n,
  targetUrl,
  failureCount,
  lastError,
  manageUrl,
}: WebhookDisabledProps) => {
  const t = msgTr(i18n);

  return (
    <AuthEmailLayout
      preview={t(webhookMsgs.endpointDisabledPreview)}
      i18n={i18n}
    >
      <AuthEmailHeading>
        {t(webhookMsgs.endpointDisabledHeadline)}
      </AuthEmailHeading>
      <AuthEmailParagraph>
        {t(webhookMsgs.endpointDisabledBody, { targetUrl, failureCount })}
      </AuthEmailParagraph>
      {lastError ? (
        <AuthEmailParagraph>
          {t(webhookMsgs.endpointDisabledLastError, { error: lastError })}
        </AuthEmailParagraph>
      ) : null}
      <AuthEmailButton
        href={manageUrl}
        label={t(webhookMsgs.endpointDisabledCta)}
      />
      <AuthEmailParagraph>
        {t(webhookMsgs.endpointDisabledHint)}
      </AuthEmailParagraph>
    </AuthEmailLayout>
  );
};

export default WebhookEndpointDisabled;
