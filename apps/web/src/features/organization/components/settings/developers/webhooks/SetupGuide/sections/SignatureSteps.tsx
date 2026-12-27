"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { SetupGuideCodeBlock } from "@/features/organization/components/settings/developers/SetupGuideCodeBlock";

import { VERIFY_CODE } from "../codeExamples";
import { Step } from "./Step";

interface SignatureStepsProps {
  isCopying: boolean;
  onCopy: () => void;
}

export function SignatureSteps({ isCopying, onCopy }: SignatureStepsProps) {
  const { t } = useLingui();

  return (
    <>
      <Step title={t`Step 3 : Set/rotate your secret`}>
        <div className="text-muted-foreground text-xs leading-relaxed">
          <Trans>
            Secrets are{" "}
            <span className="text-foreground font-medium">write-only</span>.
            After you save, we won&apos;t show it again, so store it in a secure
            place (password manager / secrets vault).
          </Trans>
        </div>
      </Step>

      <Step title={t`Step 4 : Verify the signature`}>
        <div className="text-muted-foreground text-xs leading-relaxed">
          <Trans>
            Deliveries are signed per the{" "}
            <span className="text-foreground font-medium">
              Standard Webhooks
            </span>{" "}
            spec, so the <span className="font-mono">standardwebhooks</span> or{" "}
            <span className="font-mono">svix</span> libraries verify them
            directly. We send these headers:
          </Trans>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            <li>
              <Trans>
                <span className="text-foreground font-mono">webhook-id</span>{" "}
                (delivery id, the same on every retry: dedupe on it)
              </Trans>
            </li>
            <li>
              <Trans>
                <span className="text-foreground font-mono">
                  webhook-timestamp
                </span>{" "}
                (seconds)
              </Trans>
            </li>
            <li>
              <Trans>
                <span className="text-foreground font-mono">
                  webhook-signature
                </span>{" "}
                (<span className="font-mono">v1,</span>base64 HMAC-SHA256; one
                token per secret during a rotation)
              </Trans>
            </li>
          </ul>
        </div>
        <SetupGuideCodeBlock
          title={t`Verification snippet (Node.js)`}
          code={VERIFY_CODE}
          copyText={t`Copy verify snippet`}
          copying={isCopying}
          onCopy={onCopy}
          maxHeight="max-h-[380px]"
        />
        <div className="text-muted-foreground text-xs leading-relaxed">
          <Trans>
            Reject timestamps older than 5 minutes and dedupe on{" "}
            <span className="font-mono">webhook-id</span> to stop replays. Your
            endpoint always receives the full JSON body.
          </Trans>
        </div>
      </Step>
    </>
  );
}
