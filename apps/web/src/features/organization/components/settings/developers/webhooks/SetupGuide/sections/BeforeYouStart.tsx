"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Step } from "./Step";

export function BeforeYouStart() {
  const { t } = useLingui();

  return (
    <>
      <div className="space-y-2">
        <div className="font-medium">{t`Before you start`}</div>
        <ul className="text-muted-foreground list-disc space-y-1 pl-4 text-xs leading-relaxed">
          <li>
            <Trans>
              Use an <span className="text-foreground font-medium">HTTPS</span>{" "}
              URL in production.
            </Trans>
          </li>
          <li>
            <Trans>
              Add a <span className="text-foreground font-medium">secret</span>{" "}
              and verify signatures (recommended).
            </Trans>
          </li>
          <li>
            <Trans>
              Your endpoint should respond quickly (timeouts apply). Do heavy
              work asynchronously.
            </Trans>
          </li>
        </ul>
      </div>

      <Step title={t`Step 1 : Create a webhook endpoint`}>
        <div className="text-muted-foreground text-xs leading-relaxed">
          <Trans>
            Go to Settings → Webhooks → Create webhook. Paste your endpoint URL
            and (optionally) a description.
          </Trans>
        </div>
      </Step>

      <Step title={t`Step 2 : Choose events (filters)`}>
        <div className="text-muted-foreground text-xs leading-relaxed">
          <Trans>
            Filters are stored as dotted patterns (example:{" "}
            <span className="font-mono">link.created</span>). You can also use
            wildcards like <span className="font-mono">link.*</span>,{" "}
            <span className="font-mono">*.created</span>, or{" "}
            <span className="font-mono">*.*</span>.
          </Trans>
        </div>
        <div className="bg-muted/30 rounded-md border p-3">
          <div className="text-foreground text-xs font-medium">
            {t`Available objects and actions`}
          </div>
          <ul className="text-muted-foreground mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed">
            <li>
              <Trans>
                <span className="text-foreground font-medium">Links</span>:{" "}
                <span className="font-mono">created</span>,{" "}
                <span className="font-mono">updated</span>,{" "}
                <span className="font-mono">viewed</span>,{" "}
                <span className="font-mono">duplicated</span>,{" "}
                <span className="font-mono">archived</span>,{" "}
                <span className="font-mono">unarchived</span>,{" "}
                <span className="font-mono">activated</span>,{" "}
                <span className="font-mono">deactivated</span>
              </Trans>
            </li>
            <li>
              <Trans>
                <span className="text-foreground font-medium">Documents</span>:{" "}
                <span className="font-mono">created</span>,{" "}
                <span className="font-mono">updated</span>,{" "}
                <span className="font-mono">deleted</span>,{" "}
                <span className="font-mono">downloaded</span>
              </Trans>
            </li>
            <li>
              <Trans>
                <span className="text-foreground font-medium">Folders</span>:{" "}
                <span className="font-mono">created</span>,{" "}
                <span className="font-mono">updated</span>,{" "}
                <span className="font-mono">deleted</span>,{" "}
                <span className="font-mono">downloaded</span>
              </Trans>
            </li>
            <li>
              <Trans>
                <span className="text-foreground font-medium">Datarooms</span>:{" "}
                <span className="font-mono">created</span>,{" "}
                <span className="font-mono">updated</span>,{" "}
                <span className="font-mono">deleted</span>,{" "}
                <span className="font-mono">downloaded</span>,{" "}
                <span className="font-mono">archived</span>,{" "}
                <span className="font-mono">unarchived</span>
              </Trans>
            </li>
            <li>
              <Trans>
                <span className="text-foreground font-medium">Test</span>:{" "}
                <span className="font-mono">ping</span> (sent from the dashboard
                Send test button)
              </Trans>
            </li>
            <li>
              <Trans>
                <span className="text-foreground font-medium">Viewers</span>:{" "}
                <span className="font-mono">created</span>,{" "}
                <span className="font-mono">archived</span>
              </Trans>
            </li>
            <li>
              <Trans>
                <span className="text-foreground font-medium">Groups</span>:{" "}
                <span className="font-mono">created</span>,{" "}
                <span className="font-mono">updated</span>,{" "}
                <span className="font-mono">deleted</span>
              </Trans>
            </li>
            <li>
              <Trans>
                <span className="text-foreground font-medium">Wildcards</span>:{" "}
                <span className="font-mono">*.*</span> (everything),{" "}
                <span className="font-mono">link.*</span> (all link events),{" "}
                <span className="font-mono">*.created</span> (created across all
                objects)
              </Trans>
            </li>
          </ul>
        </div>
      </Step>
    </>
  );
}
