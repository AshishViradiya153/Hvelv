"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { SetupGuideCodeBlock } from "@/features/organization/components/settings/developers/SetupGuideCodeBlock";

import { CURL_EXAMPLE, PAYLOAD_EXAMPLE } from "../codeExamples";
import { Step } from "./Step";

interface PayloadTestStepsProps {
  copyingPayload: boolean;
  onCopyPayload: () => void;
  copyingCurl: boolean;
  onCopyCurl: () => void;
}

export function PayloadTestSteps({
  copyingPayload,
  onCopyPayload,
  copyingCurl,
  onCopyCurl,
}: PayloadTestStepsProps) {
  const { t } = useLingui();

  return (
    <>
      <Step title={t`Step 5 : Understand the payload`}>
        <div className="text-muted-foreground text-xs leading-relaxed">
          <Trans>
            When an event matches your filters, we send an HTTP POST with a JSON
            body like below. The <span className="font-mono">record</span> field
            changes based on the event type (link/document/folder/etc).
          </Trans>
        </div>
        <SetupGuideCodeBlock
          title={t`Payload schema (overview)`}
          code={PAYLOAD_EXAMPLE}
          copyText={t`Copy payload schema`}
          copying={copyingPayload}
          onCopy={onCopyPayload}
          maxHeight="max-h-[380px]"
        />
      </Step>

      <Step title={t`Step 6 : Test deliveries`}>
        <div className="text-muted-foreground text-xs leading-relaxed">
          <Trans>
            For quick testing, point your webhook to a temporary URL (like
            webhook.site), or expose a local server using ngrok. Then
            create/update a link and check Settings → Webhooks → Outbound calls.
          </Trans>
        </div>
        <SetupGuideCodeBlock
          title={t`cURL example`}
          code={CURL_EXAMPLE}
          copyText={t`Copy curl example`}
          copying={copyingCurl}
          onCopy={onCopyCurl}
          maxHeight="max-h-[220px]"
        />
      </Step>
    </>
  );
}
